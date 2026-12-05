"""Chat session persistence.

Sessions are small and single-user, so they live in memory and are written
through to one JSON file. The interface is deliberately narrow so a database
implementation can replace it without touching the routers.
"""

from __future__ import annotations

import json
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Literal

import structlog
from pydantic import BaseModel, Field

from codepilot.errors import NotFoundError

logger = structlog.get_logger(__name__)

Mode = Literal["code", "debug", "explain", "review", "refactor", "dsa"]


class AgentTrace(BaseModel):
    """What one agent did during a run."""

    agent: Literal["context", "solver", "reviewer"]
    status: Literal["idle", "running", "completed", "failed", "skipped"] = "idle"
    detail: str | None = None
    duration_ms: float | None = None


class ContextFile(BaseModel):
    """A workspace excerpt the context agent handed to the solver."""

    path: str
    language: str
    start_line: int
    end_line: int
    score: float
    preview: str = ""


class ReviewFinding(BaseModel):
    """One reviewer remark."""

    severity: Literal["critical", "major", "minor", "info"] = "info"
    message: str


class ReviewReport(BaseModel):
    """The reviewer agent's structured verdict."""

    verdict: Literal["approved", "changes_requested", "not_applicable"] = "approved"
    summary: str = ""
    approach: str = ""
    time_complexity: str = ""
    space_complexity: str = ""
    findings: list[ReviewFinding] = Field(default_factory=list)


class Usage(BaseModel):
    """Token usage summed over all agents of a run."""

    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0


class StoredMessage(BaseModel):
    """One persisted chat message."""

    id: str
    role: Literal["user", "assistant"]
    content: str
    created_at: float
    status: Literal["completed", "error", "stopped"] = "completed"
    mode: Mode | None = None
    provider: str | None = None
    model: str | None = None
    error: str | None = None
    agents: list[AgentTrace] = Field(default_factory=list)
    context: list[ContextFile] = Field(default_factory=list)
    review: ReviewReport | None = None
    usage: Usage | None = None
    duration_ms: float | None = None


class Session(BaseModel):
    """A conversation."""

    id: str
    title: str
    mode: Mode = "code"
    created_at: float
    updated_at: float
    messages: list[StoredMessage] = Field(default_factory=list)

    def summary(self) -> dict[str, Any]:
        """List view without message bodies."""
        last = self.messages[-1].content if self.messages else ""
        return {
            "id": self.id,
            "title": self.title,
            "mode": self.mode,
            "created_at": self.created_at,
            "updated_at": self.updated_at,
            "message_count": len(self.messages),
            "preview": last[:140],
        }


class SessionStore:
    """Thread-safe in-memory store with JSON write-through."""

    def __init__(self, path: Path | None) -> None:
        """Load existing sessions from ``path`` when it exists."""
        self._path = path
        self._lock = threading.Lock()
        self._sessions: dict[str, Session] = {}
        self._load()

    def list(self) -> list[Session]:
        """Sessions, most recently updated first."""
        with self._lock:
            return sorted(self._sessions.values(), key=lambda s: s.updated_at, reverse=True)

    def create(self, title: str | None = None, mode: Mode = "code") -> Session:
        """Create an empty session."""
        now = time.time()
        session = Session(
            id=uuid.uuid4().hex[:12],
            title=title or "New chat",
            mode=mode,
            created_at=now,
            updated_at=now,
        )
        with self._lock:
            self._sessions[session.id] = session
        self._save()
        return session

    def get(self, session_id: str) -> Session:
        """Return a session or raise ``NotFoundError``."""
        with self._lock:
            session = self._sessions.get(session_id)
        if session is None:
            raise NotFoundError(f"session '{session_id}' not found")
        return session

    def delete(self, session_id: str) -> None:
        """Remove a session."""
        with self._lock:
            if self._sessions.pop(session_id, None) is None:
                raise NotFoundError(f"session '{session_id}' not found")
        self._save()

    def rename(self, session_id: str, title: str) -> Session:
        """Change a session title."""
        session = self.get(session_id)
        with self._lock:
            session.title = title.strip()[:120] or session.title
            session.updated_at = time.time()
        self._save()
        return session

    def append(self, session_id: str, message: StoredMessage) -> None:
        """Append a message and bump the session timestamp."""
        session = self.get(session_id)
        with self._lock:
            session.messages.append(message)
            session.updated_at = time.time()
            if message.role == "user" and session.title == "New chat":
                session.title = _title_from(message.content)
            if message.mode:
                session.mode = message.mode
        self._save()

    def stats(self) -> dict[str, Any]:
        """Aggregate run statistics for the Agent Studio."""
        runs = [m for s in self.list() for m in s.messages if m.role == "assistant" and m.agents]
        per_agent: dict[str, dict[str, Any]] = {}
        for agent in ("context", "solver", "reviewer"):
            traces = [t for m in runs for t in m.agents if t.agent == agent]
            done = [t for t in traces if t.status == "completed" and t.duration_ms is not None]
            per_agent[agent] = {
                "runs": len(traces),
                "completed": len(done),
                "failed": sum(1 for t in traces if t.status == "failed"),
                "avg_ms": round(sum(t.duration_ms or 0 for t in done) / len(done), 1)
                if done
                else None,
            }
        verdicts = [m.review.verdict for m in runs if m.review]
        return {
            "sessions": len(self._sessions),
            "runs": len(runs),
            "tokens": sum(m.usage.total_tokens for m in runs if m.usage),
            "approved": verdicts.count("approved"),
            "changes_requested": verdicts.count("changes_requested"),
            "agents": per_agent,
            "recent": [
                {
                    "session_id": s.id,
                    "session_title": s.title,
                    "message_id": m.id,
                    "created_at": m.created_at,
                    "mode": m.mode,
                    "model": m.model,
                    "provider": m.provider,
                    "status": m.status,
                    "duration_ms": m.duration_ms,
                    "tokens": m.usage.total_tokens if m.usage else None,
                    "verdict": m.review.verdict if m.review else None,
                    "agents": [t.model_dump() for t in m.agents],
                }
                for s in self.list()
                for m in s.messages
                if m.role == "assistant" and m.agents
            ][:25],
        }

    def save(self) -> None:
        """Persist current state."""
        self._save()

    def _load(self) -> None:
        if self._path is None or not self._path.is_file():
            return
        try:
            raw = json.loads(self._path.read_text(encoding="utf-8"))
            for item in raw.get("sessions", []):
                session = Session.model_validate(item)
                self._sessions[session.id] = session
            logger.info("sessions_loaded", count=len(self._sessions))
        except (OSError, ValueError) as error:
            logger.warning("sessions_load_failed", error=str(error))

    def _save(self) -> None:
        if self._path is None:
            return
        with self._lock:
            payload = {"sessions": [s.model_dump(mode="json") for s in self._sessions.values()]}
        try:
            self._path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self._path.with_suffix(".tmp")
            tmp.write_text(json.dumps(payload), encoding="utf-8")
            tmp.replace(self._path)
        except OSError as error:
            logger.warning("sessions_save_failed", error=str(error))


def _title_from(content: str) -> str:
    line = next((ln.strip() for ln in content.splitlines() if ln.strip()), "New chat")
    line = line.lstrip("#>*- ").strip()
    return (line[:60] + "…") if len(line) > 60 else line
