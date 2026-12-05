"""In-process index over the local workspace.

The index walks the configured repository once (lazily, on first use), keeps
each text file split into overlapping line windows, and answers queries with a
BM25 ranking. It needs no external services, so retrieval works on a laptop
with nothing but the backend running; the Qdrant-backed semantic index can
replace it behind the same ``search`` signature.
"""

from __future__ import annotations

import asyncio
import math
import re
import time
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path, PurePosixPath

import structlog

from codepilot.errors import InvalidRequestError, NotFoundError

logger = structlog.get_logger(__name__)

_SKIP_DIRS = frozenset(
    {
        ".git",
        ".claude",
        ".hg",
        ".svn",
        ".venv",
        "venv",
        "env",
        "node_modules",
        "dist",
        "build",
        "out",
        ".next",
        ".cache",
        ".data",
        "__pycache__",
        ".mypy_cache",
        ".pytest_cache",
        ".ruff_cache",
        ".import_linter_cache",
        ".idea",
        ".vscode",
        "coverage",
        ".turbo",
    },
)

_LANGUAGES: dict[str, str] = {
    ".py": "python",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".js": "javascript",
    ".jsx": "javascript",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".json": "json",
    ".md": "markdown",
    ".mdx": "markdown",
    ".css": "css",
    ".scss": "css",
    ".html": "html",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".toml": "toml",
    ".ini": "ini",
    ".cfg": "ini",
    ".sh": "bash",
    ".ps1": "powershell",
    ".sql": "sql",
    ".java": "java",
    ".kt": "kotlin",
    ".go": "go",
    ".rs": "rust",
    ".c": "c",
    ".h": "c",
    ".cpp": "cpp",
    ".hpp": "cpp",
    ".cs": "csharp",
    ".rb": "ruby",
    ".php": "php",
    ".swift": "swift",
    ".txt": "text",
}

_SPECIAL_FILES = {"Dockerfile": "dockerfile", "Makefile": "makefile", ".env.example": "ini"}
_SKIP_FILES = frozenset({"package-lock.json", "uv.lock", "yarn.lock", "pnpm-lock.yaml", ".env"})

_WINDOW = 40
_STRIDE = 30
_TOKEN = re.compile(r"[A-Za-z_][A-Za-z0-9_]*|\d+")
_CAMEL = re.compile(r"(?<=[a-z0-9])(?=[A-Z])")
_STOP = frozenset(
    {
        "the",
        "a",
        "an",
        "and",
        "or",
        "of",
        "to",
        "in",
        "is",
        "it",
        "for",
        "on",
        "with",
        "this",
        "that",
        "be",
        "as",
        "are",
        "how",
        "what",
        "does",
        "do",
        "i",
        "me",
        "my",
        "can",
        "you",
        "please",
        "explain",
        "show",
        "where",
        "why",
        "which",
        "file",
        "code",
    },
)


def tokenize(text: str) -> list[str]:
    """Split text into lowercase identifier parts (snake and camel case aware)."""
    tokens: list[str] = []
    for raw in _TOKEN.findall(text):
        parts = [p for chunk in raw.split("_") for p in _CAMEL.split(chunk) if p]
        for part in [raw, *parts] if len(parts) > 1 else [raw]:
            lowered = part.lower()
            if len(lowered) > 1 and lowered not in _STOP:
                tokens.append(lowered)
    return tokens


@dataclass(frozen=True)
class FileEntry:
    """One indexed file."""

    path: str
    language: str
    size: int
    lines: int


@dataclass(frozen=True)
class Chunk:
    """A window of lines from one file."""

    id: str
    path: str
    language: str
    start_line: int
    end_line: int
    content: str
    term_counts: Counter[str] = field(compare=False, hash=False)
    length: int = 0


@dataclass(frozen=True)
class SearchHit:
    """One ranked retrieval result."""

    chunk: Chunk
    score: float
    coverage: float = 0.0
    raw_score: float = 0.0


@dataclass
class IndexStats:
    """Summary reported by the workspace endpoint."""

    root: str
    name: str
    files: int
    chunks: int
    languages: dict[str, int]
    indexed_at: float | None
    duration_ms: float | None


class WorkspaceIndex:
    """Lazily built lexical index over one directory tree."""

    def __init__(self, root: Path, *, max_file_bytes: int, max_files: int) -> None:
        """Bind the index to a root without touching the filesystem."""
        self._root = root
        self._max_file_bytes = max_file_bytes
        self._max_files = max_files
        self._files: dict[str, FileEntry] = {}
        self._chunks: list[Chunk] = []
        self._doc_freq: Counter[str] = Counter()
        self._avg_len = 1.0
        self._indexed_at: float | None = None
        self._duration_ms: float | None = None
        self._lock = asyncio.Lock()

    @property
    def root(self) -> Path:
        """Absolute workspace root."""
        return self._root

    async def ensure_built(self) -> None:
        """Build the index once; concurrent callers share the same build."""
        if self._indexed_at is not None:
            return
        async with self._lock:
            if self._indexed_at is None:
                await asyncio.to_thread(self._build)

    async def rebuild(self) -> IndexStats:
        """Drop and rebuild the index (after the user edits files)."""
        async with self._lock:
            await asyncio.to_thread(self._build)
        return self.stats()

    def stats(self) -> IndexStats:
        """Report what is indexed."""
        languages = Counter(entry.language for entry in self._files.values())
        return IndexStats(
            root=str(self._root),
            name=self._root.name,
            files=len(self._files),
            chunks=len(self._chunks),
            languages=dict(languages.most_common()),
            indexed_at=self._indexed_at,
            duration_ms=self._duration_ms,
        )

    def files(self) -> list[FileEntry]:
        """All indexed files sorted by path."""
        return sorted(self._files.values(), key=lambda entry: entry.path)

    def read(self, relative: str) -> tuple[FileEntry, str]:
        """Read one indexed file by its workspace-relative POSIX path.

        Raises:
            InvalidRequestError: The path escapes the workspace.
            NotFoundError: The path is not an indexed text file.
        """
        normalized = str(PurePosixPath(relative.replace("\\", "/")))
        target = (self._root / normalized).resolve()
        if not target.is_relative_to(self._root):
            raise InvalidRequestError("path is outside the workspace")
        entry = self._files.get(normalized)
        if entry is None or not target.is_file():
            raise NotFoundError(f"file '{relative}' is not in the workspace index")
        return entry, target.read_text(encoding="utf-8", errors="replace")

    def search(self, query: str, top_k: int = 5) -> list[SearchHit]:
        """Rank chunks against a natural-language or identifier query (BM25)."""
        terms = tokenize(query)
        if not terms or not self._chunks:
            return []
        total = len(self._chunks)
        k1, b = 1.4, 0.75
        idf = {
            term: math.log(1 + (total - self._doc_freq[term] + 0.5) / (self._doc_freq[term] + 0.5))
            for term in set(terms)
            if self._doc_freq[term]
        }
        if not idf:
            return []
        scored: list[SearchHit] = []
        lowered_query = query.lower()
        for chunk in self._chunks:
            score = 0.0
            matched = 0
            for term, weight in idf.items():
                tf = chunk.term_counts.get(term, 0)
                if tf:
                    matched += 1
                    norm = tf + k1 * (1 - b + b * chunk.length / self._avg_len)
                    score += weight * tf * (k1 + 1) / norm
            if score <= 0:
                continue
            # Paths named in the question are a strong signal.
            stem = PurePosixPath(chunk.path).stem.lower()
            if stem and len(stem) > 2 and stem in lowered_query:
                score *= 1.6
            scored.append(
                SearchHit(chunk=chunk, score=score, coverage=matched / len(set(terms))),
            )
        scored.sort(key=lambda hit: hit.score, reverse=True)

        # Keep at most two windows per file so one large file cannot crowd out the rest.
        per_file: Counter[str] = Counter()
        results: list[SearchHit] = []
        for hit in scored:
            if per_file[hit.chunk.path] >= 2:
                continue
            per_file[hit.chunk.path] += 1
            results.append(hit)
            if len(results) >= top_k:
                break
        if results:
            top = results[0].score
            results = [
                SearchHit(
                    chunk=h.chunk,
                    score=round(h.score / top, 3),
                    coverage=round(h.coverage, 3),
                    raw_score=round(h.score, 3),
                )
                for h in results
            ]
        return results

    # ------------------------------------------------------------------ build

    def _build(self) -> None:
        started = time.perf_counter()
        files: dict[str, FileEntry] = {}
        chunks: list[Chunk] = []
        doc_freq: Counter[str] = Counter()
        for path in self._walk():
            if len(files) >= self._max_files:
                logger.warning("workspace_file_limit_reached", limit=self._max_files)
                break
            relative = path.relative_to(self._root).as_posix()
            try:
                text = path.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            language = _language_for(path)
            lines = text.splitlines()
            files[relative] = FileEntry(
                path=relative,
                language=language,
                size=path.stat().st_size,
                lines=len(lines),
            )
            for start in range(0, max(len(lines), 1), _STRIDE):
                window = lines[start : start + _WINDOW]
                body = "\n".join(window)
                if not body.strip():
                    continue
                counts = Counter(tokenize(f"{relative}\n{body}"))
                doc_freq.update(counts.keys())
                chunks.append(
                    Chunk(
                        id=f"{relative}:{start + 1}",
                        path=relative,
                        language=language,
                        start_line=start + 1,
                        end_line=start + len(window),
                        content=body,
                        term_counts=counts,
                        length=sum(counts.values()),
                    ),
                )
                if start + _WINDOW >= len(lines):
                    break
        self._files = files
        self._chunks = chunks
        self._doc_freq = doc_freq
        self._avg_len = (sum(c.length for c in chunks) / len(chunks)) if chunks else 1.0
        self._indexed_at = time.time()
        self._duration_ms = round((time.perf_counter() - started) * 1000, 1)
        logger.info(
            "workspace_indexed",
            root=str(self._root),
            files=len(files),
            chunks=len(chunks),
            duration_ms=self._duration_ms,
        )

    def _walk(self) -> list[Path]:
        found: list[Path] = []
        stack = [self._root]
        while stack:
            current = stack.pop()
            try:
                entries = sorted(current.iterdir(), key=lambda p: p.name)
            except OSError:
                continue
            for entry in entries:
                if entry.is_symlink():
                    continue
                if entry.is_dir():
                    if entry.name not in _SKIP_DIRS and not entry.name.startswith(".taste"):
                        stack.append(entry)
                    continue
                if entry.name in _SKIP_FILES or not _is_indexable(entry):
                    continue
                try:
                    if entry.stat().st_size > self._max_file_bytes:
                        continue
                except OSError:
                    continue
                found.append(entry)
        return found


def _is_indexable(path: Path) -> bool:
    return path.name in _SPECIAL_FILES or path.suffix.lower() in _LANGUAGES


def _language_for(path: Path) -> str:
    return _SPECIAL_FILES.get(path.name) or _LANGUAGES.get(path.suffix.lower(), "text")
