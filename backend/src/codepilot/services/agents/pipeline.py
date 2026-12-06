"""The Context → Solver → Reviewer agent pipeline.

One user turn runs three agents in sequence and yields typed events that the
API streams to the browser as Server-Sent Events:

* **Context** retrieves workspace excerpts relevant to the question (no LLM
  call; lexical retrieval over the local index) and decides whether they are
  relevant enough to send.
* **Solver** streams the answer, structured into ``##`` sections the UI turns
  into tabs.
* **Reviewer** independently checks the answer and returns a JSON verdict with
  complexity and findings. It never edits the answer: writing and reviewing are
  separate responsibilities.
"""

from __future__ import annotations

import json
import re
import time
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any, Protocol

import structlog

from codepilot.errors import CodePilotError
from codepilot.llm.contracts import LLMProvider
from codepilot.models.llm import (
    CompletionRequest,
    Message,
    MessageEndEvent,
    MessageRole,
    ProviderId,
    ProviderRecord,
    TextDeltaEvent,
)
from codepilot.services.sessions import (
    AgentTrace,
    ContextFile,
    Mode,
    ReviewFinding,
    ReviewReport,
    StoredMessage,
    Usage,
)
from codepilot.services.workspace import SearchHit, WorkspaceIndex

logger = structlog.get_logger(__name__)

_PROJECT_HINTS = re.compile(
    r"\b(this|our|my|the)\s+(project|repo|repository|codebase|backend|frontend|app|service)\b"
    r"|\bcodepilot\b|[\w-]+\.(py|tsx?|jsx?|md|toml|ya?ml|json|css)\b|/\w+",
    re.IGNORECASE,
)

_MODE_BRIEFS: dict[str, str] = {
    "code": (
        "Write correct, idiomatic, production-quality code for the request. Use these sections:\n"
        "## Solution — the complete code in one fenced block with a language tag.\n"
        "## Explanation — how it works, step by step, concise.\n"
        "## Complexity — time and space with a one-line justification each.\n"
        "## Trade-offs — alternatives and when you would pick them."
    ),
    "dsa": (
        "Solve the algorithm problem like a strong interview candidate. Use these sections:\n"
        "## Solution — the optimal solution in one fenced code block (Python unless another "
        'language is asked), including a short `if __name__ == "__main__":` demo that '
        "prints results for the examples.\n"
        "## Explanation — the key insight, then the algorithm step by step, and a brief dry run.\n"
        "## Complexity — time and space of the optimal solution, and of the brute force.\n"
        "## Trade-offs — brute force vs optimal, edge cases to watch."
    ),
    "debug": (
        "Find and fix the bug. Use these sections:\n"
        "## Diagnosis — the root cause, pointing at the exact line or condition.\n"
        "## Fix — the corrected code in a fenced block.\n"
        "## Explanation — why it failed and why the fix works.\n"
        "## Prevention — a test or guard that would have caught it."
    ),
    "explain": (
        "Explain clearly for an experienced engineer. Use these sections:\n"
        "## Overview — what it is and why it exists, in a few sentences.\n"
        "## How it works — the mechanics, with short code references where useful.\n"
        "## Key details — edge cases, gotchas, design choices."
    ),
    "review": (
        "Review the code like a senior engineer. Use these sections:\n"
        "## Summary — overall assessment in two or three sentences.\n"
        "## Issues — a list ordered by severity (bug, security, performance, style), each with "
        "the location and the fix.\n"
        "## Improved version — the revised code in a fenced block."
    ),
    "refactor": (
        "Refactor for readability and maintainability without changing behaviour. Use these "
        "sections:\n"
        "## Refactored — the full refactored code in a fenced block.\n"
        "## Changes — a list of what changed and why.\n"
        "## Trade-offs — anything you deliberately left alone."
    ),
}

# Answers for the browser extension are pasted straight into LeetCode's editor,
# so they must use the judge's exact signature and must not print or read input.
_LEETCODE_BRIEFS: dict[str, str] = {
    "dsa": (
        "The user is solving this problem on LeetCode. Use these sections:\n"
        "## Solution — ONE fenced code block in the language the user asked for, containing "
        "only what LeetCode's editor expects: the given class and method signature exactly as "
        "in the starter code, plus any helper classes. No main function, no demo, no input "
        "reading, no printing, no example tests.\n"
        "## Explanation — the key insight, then the algorithm step by step, and a brief dry run "
        "on the first example.\n"
        "## Complexity — time and space with a one-line justification each.\n"
        "## Trade-offs — brute force vs optimal, and edge cases the judge is likely to test."
    ),
    "explain": (
        "The user is solving this problem on LeetCode and wants hints, NOT the solution. "
        "Never write the full solution or a complete code block. Use these sections:\n"
        "## Hint 1 — a nudge toward the right way of looking at the problem.\n"
        "## Hint 2 — the data structure or technique that unlocks it, and why.\n"
        "## Hint 3 — the core idea of the algorithm in plain words, at most a few lines of "
        "pseudocode.\n"
        "## Target complexity — the time and space an optimal solution reaches."
    ),
    "review": (
        "The user is solving this problem on LeetCode and wants their own code reviewed. "
        "Use these sections:\n"
        "## Verdict — would it pass the judge (correctness, and time limit given the "
        "constraints)? Be specific.\n"
        "## Issues — bugs, failing edge cases with a concrete input, and complexity problems, "
        "ordered by severity.\n"
        "## Fixed version — the corrected code in ONE fenced block, keeping the user's approach "
        "and LeetCode's exact signature; no main function, no printing.\n"
        "## Complexity — time and space of the fixed version."
    ),
    "debug": (
        "The user's LeetCode submission fails. Use these sections:\n"
        "## Diagnosis — the root cause, pointing at the exact line or condition, with an input "
        "that breaks it.\n"
        "## Fix — the corrected code in ONE fenced block with LeetCode's exact signature; no "
        "main function, no printing.\n"
        "## Explanation — why it failed and why the fix works."
    ),
}


def solver_brief(mode: str, target: str | None = None) -> str:
    """Section brief for the Solver; LeetCode requests get judge-ready variants."""
    if target == "leetcode" and mode in _LEETCODE_BRIEFS:
        return _LEETCODE_BRIEFS[mode]
    return _MODE_BRIEFS.get(mode, _MODE_BRIEFS["code"])


_SOLVER_SYSTEM = (
    "You are the Solver agent of CodePilot AI, a coding assistant for software engineers. "
    "Be precise and direct; no filler, no apologies. Prefer clear names and small functions. "
    "Always put code in fenced blocks with a language tag. If workspace excerpts are provided, "
    "ground your answer in them and cite file paths; if they are irrelevant, ignore them. "
    "If the request is conversational or a quick question, answer briefly without sections."
)

_REVIEWER_SYSTEM = (
    "You are the Reviewer agent of CodePilot AI. You check another agent's answer for "
    "correctness, bugs, edge cases and complexity claims. You never rewrite the answer. "
    "Reply with ONLY a JSON object, no prose, no code fences, with keys: "
    '"verdict" ("approved" or "changes_requested" or "not_applicable" when the answer has '
    'no code or algorithm to check), "summary" (one sentence), "approach" (under 12 words), '
    '"time_complexity" (e.g. "O(n log n)" or ""), "space_complexity" (or ""), '
    '"findings" (array of at most 4 objects {"severity": "critical"|"major"|"minor"|"info", '
    '"message": short string}).'
)


class ProviderSource(Protocol):
    """The slice of the provider registry the pipeline needs."""

    @property
    def default_provider(self) -> ProviderId:
        """Configured default provider."""
        ...

    def describe(self) -> list[ProviderRecord]:
        """Configured state of every provider."""
        ...

    def is_configured(self, provider_id: ProviderId) -> bool:
        """Whether a provider has credentials."""
        ...

    def get(self, provider_id: ProviderId) -> LLMProvider:
        """Return a ready provider."""
        ...

    def parse(self, provider_id: str) -> ProviderId:
        """Parse a client-supplied identifier."""
        ...


@dataclass
class RunRequest:
    """One user turn."""

    content: str
    mode: Mode
    provider: ProviderId
    model: str | None
    history: list[StoredMessage]
    review: bool = True
    use_context: bool = True
    target: str | None = None


@dataclass
class RunState:
    """Mutable result accumulated while the run streams."""

    message: StoredMessage
    traces: dict[str, AgentTrace] = field(default_factory=dict)
    usage: Usage = field(default_factory=Usage)


Event = dict[str, Any]


class AgentPipeline:
    """Runs the three agents for one turn and yields UI events."""

    def __init__(self, registry: ProviderSource, index: WorkspaceIndex) -> None:
        """Bind the model registry and the workspace index."""
        self._registry = registry
        self._index = index

    def resolve_provider(self, requested: str | None) -> ProviderId:
        """Pick the requested provider, else the default, else any configured one."""
        if requested:
            return self._registry.parse(requested)
        default = self._registry.default_provider
        if self._registry.is_configured(default) and default is not ProviderId.OLLAMA:
            return default
        cloud = [
            r.id
            for r in self._registry.describe()
            if r.configured and r.id is not ProviderId.OLLAMA
        ]
        return cloud[0] if cloud else ProviderId.OLLAMA

    async def run(self, request: RunRequest, state: RunState) -> AsyncIterator[Event]:
        """Execute the pipeline, mutating ``state`` and yielding events."""
        started = time.perf_counter()
        provider = self._registry.get(request.provider)
        model = request.model or provider.default_model
        state.message.provider = request.provider.value
        state.message.model = model
        for agent in ("context", "solver", "reviewer"):
            state.traces[agent] = AgentTrace(agent=agent)
        state.message.agents = list(state.traces.values())
        yield {"type": "run.started", "provider": request.provider.value, "model": model}

        # ---------------------------------------------------------- context
        hits: list[SearchHit] = []
        async for event in self._context_agent(request, state):
            if event.get("type") == "_hits":
                hits = event["hits"]
                continue
            yield event

        # ----------------------------------------------------------- solver
        async for event in self._solver_agent(request, state, provider, model, hits):
            yield event

        # --------------------------------------------------------- reviewer
        if request.review and state.message.content.strip():
            async for event in self._reviewer_agent(request, state, provider, model):
                yield event
        else:
            yield self._trace(state, "reviewer", "skipped", "Review disabled for this turn")

        state.message.usage = state.usage
        state.message.duration_ms = round((time.perf_counter() - started) * 1000, 1)
        yield {
            "type": "run.usage",
            "usage": state.usage.model_dump(),
            "duration_ms": state.message.duration_ms,
        }

    # ------------------------------------------------------------- agents

    async def _context_agent(self, request: RunRequest, state: RunState) -> AsyncIterator[Event]:
        t0 = time.perf_counter()
        yield self._trace(state, "context", "running", "Searching the workspace index")
        if not request.use_context or request.target == "leetcode":
            yield self._trace(state, "context", "skipped", "Workspace context turned off", t0)
            return
        await self._index.ensure_built()
        hits = self._index.search(request.content, top_k=6)
        explicit = bool(_PROJECT_HINTS.search(request.content))
        threshold = 0.34 if explicit else 0.6
        relevant = [h for h in hits if h.coverage >= threshold and h.raw_score >= 4.0]
        if request.mode == "dsa" and not explicit:
            relevant = []
        relevant = relevant[:4]
        files = [
            ContextFile(
                path=h.chunk.path,
                language=h.chunk.language,
                start_line=h.chunk.start_line,
                end_line=h.chunk.end_line,
                score=h.score,
                preview=h.chunk.content[:600],
            )
            for h in relevant
        ]
        state.message.context = files
        yield {"type": "context.files", "files": [f.model_dump() for f in files]}
        yield {"type": "_hits", "hits": relevant}
        stats = self._index.stats()
        detail = (
            f"Retrieved {len(files)} excerpt{'s' if len(files) != 1 else ''} "
            f"from {stats.files} files"
            if files
            else f"No relevant workspace code (searched {stats.files} files)"
        )
        yield self._trace(state, "context", "completed", detail, t0)

    async def _solver_agent(
        self,
        request: RunRequest,
        state: RunState,
        provider: LLMProvider,
        model: str,
        hits: list[SearchHit],
    ) -> AsyncIterator[Event]:
        t0 = time.perf_counter()
        yield self._trace(state, "solver", "running", f"Generating with {model}")
        brief = solver_brief(request.mode, request.target)
        messages = [
            Message(
                role=MessageRole.SYSTEM,
                content=f"{_SOLVER_SYSTEM}\n\n{brief}",
            ),
        ]
        for past in request.history[-8:]:
            if past.content.strip() and past.status == "completed":
                role = MessageRole.USER if past.role == "user" else MessageRole.ASSISTANT
                messages.append(Message(role=role, content=past.content[:6000]))
        prompt = request.content
        if hits:
            excerpts = "\n\n".join(
                f"### {h.chunk.path} (lines {h.chunk.start_line}-{h.chunk.end_line})\n"
                f"```{h.chunk.language}\n{h.chunk.content}\n```"
                for h in hits
            )
            prompt = (
                "Workspace excerpts retrieved by the Context agent:\n\n"
                f"{excerpts}\n\n---\n\n{prompt}"
            )
        messages.append(Message(role=MessageRole.USER, content=prompt))
        completion = CompletionRequest(
            messages=messages,
            model=model,
            temperature=0.2,
            max_output_tokens=2048,
        )
        try:
            async for event in provider.stream(completion):
                if isinstance(event, TextDeltaEvent):
                    state.message.content += event.text
                    yield {"type": "solver.delta", "text": event.text}
                elif isinstance(event, MessageEndEvent) and event.usage:
                    self._add_usage(state, event.usage.input_tokens, event.usage.output_tokens)
        except CodePilotError as error:
            yield self._trace(state, "solver", "failed", error.message, t0)
            raise
        words = len(state.message.content.split())
        yield self._trace(state, "solver", "completed", f"Answered in {words} words", t0)

    async def _reviewer_agent(
        self,
        request: RunRequest,
        state: RunState,
        provider: LLMProvider,
        model: str,
    ) -> AsyncIterator[Event]:
        t0 = time.perf_counter()
        yield self._trace(state, "reviewer", "running", "Checking correctness and complexity")
        completion = CompletionRequest(
            messages=[
                Message(role=MessageRole.SYSTEM, content=_REVIEWER_SYSTEM),
                Message(
                    role=MessageRole.USER,
                    content=(
                        f"Task:\n{request.content[:4000]}\n\n"
                        f"Answer to review:\n{state.message.content[:9000]}"
                    ),
                ),
            ],
            model=model,
            temperature=0,
            max_output_tokens=500,
        )
        try:
            result = await provider.complete(completion)
        except CodePilotError as error:
            # A failed review must not discard a good answer.
            logger.warning("reviewer_failed", error=error.message)
            yield self._trace(state, "reviewer", "failed", error.message, t0)
            return
        if result.usage:
            self._add_usage(state, result.usage.input_tokens, result.usage.output_tokens)
        report = parse_review(result.content or "")
        state.message.review = report
        yield {"type": "reviewer.report", "review": report.model_dump()}
        label = {
            "approved": "Approved",
            "changes_requested": "Changes requested",
            "not_applicable": "Nothing to verify",
        }[report.verdict]
        yield self._trace(state, "reviewer", "completed", label, t0)

    # ------------------------------------------------------------ helpers

    def _trace(
        self,
        state: RunState,
        agent: str,
        status: str,
        detail: str | None = None,
        started: float | None = None,
    ) -> Event:
        trace = state.traces[agent]
        trace.status = status  # type: ignore[assignment]
        trace.detail = detail
        if started is not None:
            trace.duration_ms = round((time.perf_counter() - started) * 1000, 1)
        state.message.agents = list(state.traces.values())
        return {"type": "agent.status", "agent": trace.model_dump()}

    @staticmethod
    def _add_usage(state: RunState, input_tokens: int, output_tokens: int) -> None:
        state.usage = Usage(
            input_tokens=state.usage.input_tokens + input_tokens,
            output_tokens=state.usage.output_tokens + output_tokens,
            total_tokens=state.usage.total_tokens + input_tokens + output_tokens,
        )


_JSON_OBJECT = re.compile(r"\{.*\}", re.DOTALL)


def parse_review(text: str) -> ReviewReport:
    """Parse the reviewer's JSON leniently; small local models add noise."""
    match = _JSON_OBJECT.search(text)
    if not match:
        return ReviewReport(verdict="not_applicable", summary=text.strip()[:240])
    try:
        data = json.loads(match.group(0))
    except json.JSONDecodeError:
        return ReviewReport(verdict="not_applicable", summary="Reviewer returned malformed output")
    verdict = str(data.get("verdict", "approved")).strip().lower()
    if verdict not in {"approved", "changes_requested", "not_applicable"}:
        verdict = "approved"
    findings = []
    for item in data.get("findings") or []:
        if isinstance(item, dict) and item.get("message"):
            severity = str(item.get("severity", "info")).lower()
            if severity not in {"critical", "major", "minor", "info"}:
                severity = "info"
            findings.append(ReviewFinding(severity=severity, message=str(item["message"])[:300]))
        elif isinstance(item, str) and item.strip():
            findings.append(ReviewFinding(message=item.strip()[:300]))
    return ReviewReport(
        verdict=verdict,
        summary=str(data.get("summary", ""))[:300],
        approach=str(data.get("approach", ""))[:120],
        time_complexity=str(data.get("time_complexity", ""))[:60],
        space_complexity=str(data.get("space_complexity", ""))[:60],
        findings=findings[:4],
    )
