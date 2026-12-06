"""Chat sessions and the streaming agent run endpoint.

``POST /v1/sessions/{id}/runs`` streams the Context → Solver → Reviewer
pipeline as Server-Sent Events. Each ``data:`` line is one JSON event; the
final event is ``run.completed`` or ``run.failed``. The assistant message is
persisted even when the client disconnects mid-stream.
"""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from collections.abc import AsyncIterator
from typing import Any, Literal

import structlog
from fastapi import APIRouter, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from codepilot.api.deps import ContainerDep
from codepilot.errors import CodePilotError
from codepilot.services.agents import RunRequest, RunState
from codepilot.services.sessions import Mode, StoredMessage

logger = structlog.get_logger(__name__)

router = APIRouter(prefix="/v1", tags=["sessions"])


class CreateSessionRequest(BaseModel):
    """Optional fields for a new session."""

    title: str | None = Field(default=None, max_length=120)
    mode: Mode = "code"


class RenameSessionRequest(BaseModel):
    """New title for a session."""

    title: str = Field(min_length=1, max_length=120)


class RunRequestBody(BaseModel):
    """One user turn."""

    content: str = Field(min_length=1, max_length=40_000)
    mode: Mode = "code"
    provider: str | None = None
    model: str | None = Field(default=None, max_length=200)
    review: bool = True
    use_context: bool = True
    target: Literal["leetcode"] | None = Field(
        default=None,
        description="Where the answer will be used; 'leetcode' asks for judge-ready code.",
    )


@router.get("/sessions", summary="List chat sessions")
async def list_sessions(container: ContainerDep) -> dict[str, Any]:
    """Return session summaries, most recent first."""
    return {"sessions": [s.summary() for s in container.sessions.list()]}


@router.post("/sessions", status_code=201, summary="Create a chat session")
async def create_session(
    container: ContainerDep,
    body: CreateSessionRequest | None = None,
) -> dict[str, Any]:
    """Create an empty session."""
    request = body or CreateSessionRequest()
    session = container.sessions.create(request.title, request.mode)
    return session.summary()


@router.get("/sessions/{session_id}", summary="Get a session with its messages")
async def get_session(session_id: str, container: ContainerDep) -> dict[str, Any]:
    """Return the full session."""
    return container.sessions.get(session_id).model_dump(mode="json")


@router.patch("/sessions/{session_id}", summary="Rename a session")
async def rename_session(
    session_id: str,
    body: RenameSessionRequest,
    container: ContainerDep,
) -> dict[str, Any]:
    """Change a session's title."""
    return container.sessions.rename(session_id, body.title).summary()


@router.delete("/sessions/{session_id}", status_code=204, summary="Delete a session")
async def delete_session(session_id: str, container: ContainerDep) -> Response:
    """Remove a session and its messages."""
    container.sessions.delete(session_id)
    return Response(status_code=204)


@router.post("/sessions/{session_id}/runs", summary="Run the agent pipeline (SSE stream)")
async def run_turn(
    session_id: str,
    body: RunRequestBody,
    container: ContainerDep,
) -> StreamingResponse:
    """Append the user's message and stream the agents' work."""
    store = container.sessions
    session = store.get(session_id)
    pipeline = container.pipeline
    provider_id = pipeline.resolve_provider(body.provider)
    # Fail fast (as a normal JSON error) when the provider cannot be used at all.
    container.llm_registry.get(provider_id)

    history = list(session.messages)
    now = time.time()
    user_message = StoredMessage(
        id=uuid.uuid4().hex[:12],
        role="user",
        content=body.content,
        created_at=now,
        mode=body.mode,
    )
    store.append(session_id, user_message)
    assistant = StoredMessage(
        id=uuid.uuid4().hex[:12],
        role="assistant",
        content="",
        created_at=time.time(),
        mode=body.mode,
    )
    state = RunState(message=assistant)
    request = RunRequest(
        content=body.content,
        mode=body.mode,
        provider=provider_id,
        model=body.model,
        history=history,
        review=body.review,
        use_context=body.use_context,
        target=body.target,
    )

    async def events() -> AsyncIterator[str]:
        outcome: str = "stopped"
        try:
            yield _sse(
                {
                    "type": "run.accepted",
                    "session_id": session_id,
                    "session_title": store.get(session_id).title,
                    "user_message": user_message.model_dump(mode="json"),
                    "assistant_message_id": assistant.id,
                },
            )
            async for event in pipeline.run(request, state):
                yield _sse(event)
            outcome = "completed"
            assistant.status = "completed"
            yield _sse({"type": "run.completed", "message": assistant.model_dump(mode="json")})
        except CodePilotError as error:
            outcome = "error"
            assistant.status = "error"
            assistant.error = error.message
            logger.warning("agent_run_failed", code=error.code, error=error.message)
            yield _sse(
                {
                    "type": "run.failed",
                    "error": {"code": error.code, "message": error.message},
                    "message": assistant.model_dump(mode="json"),
                },
            )
        except (asyncio.CancelledError, GeneratorExit):
            assistant.status = "stopped"
            raise
        except Exception as error:  # pragma: no cover - defensive
            outcome = "error"
            assistant.status = "error"
            assistant.error = "Unexpected error while running the agents."
            logger.exception("agent_run_crashed", error=str(error))
            yield _sse(
                {
                    "type": "run.failed",
                    "error": {"code": "internal_error", "message": assistant.error},
                    "message": assistant.model_dump(mode="json"),
                },
            )
        finally:
            if outcome == "stopped":
                assistant.status = "stopped"
            if assistant.content or assistant.status != "stopped":
                store.append(session_id, assistant)

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def _sse(event: dict[str, Any]) -> str:
    return f"data: {json.dumps(event, default=str)}\n\n"
