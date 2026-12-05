"""Workspace browsing, retrieval and code execution endpoints."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from codepilot.api.deps import ContainerDep

router = APIRouter(prefix="/v1", tags=["workspace"])


@router.get("/workspace", summary="Workspace summary and index status")
async def workspace_summary(container: ContainerDep) -> dict[str, Any]:
    """Name, root, file and chunk counts, language mix."""
    await container.workspace.ensure_built()
    stats = container.workspace.stats()
    return {
        "name": stats.name,
        "root": stats.root,
        "files": stats.files,
        "chunks": stats.chunks,
        "languages": stats.languages,
        "indexed_at": stats.indexed_at,
        "duration_ms": stats.duration_ms,
        "retrieval": "bm25",
    }


@router.post("/workspace/reindex", summary="Rebuild the workspace index")
async def reindex(container: ContainerDep) -> dict[str, Any]:
    """Re-scan the workspace after files change."""
    stats = await container.workspace.rebuild()
    return {"files": stats.files, "chunks": stats.chunks, "duration_ms": stats.duration_ms}


@router.get("/workspace/files", summary="List indexed files")
async def list_files(container: ContainerDep) -> dict[str, Any]:
    """Every indexed file with language, size and line count."""
    await container.workspace.ensure_built()
    return {
        "files": [
            {"path": f.path, "language": f.language, "size": f.size, "lines": f.lines}
            for f in container.workspace.files()
        ],
    }


@router.get("/workspace/file", summary="Read one file")
async def read_file(
    container: ContainerDep,
    path: str = Query(min_length=1, max_length=1024),
) -> dict[str, Any]:
    """Return the text of one indexed file."""
    await container.workspace.ensure_built()
    entry, content = container.workspace.read(path)
    return {
        "path": entry.path,
        "language": entry.language,
        "size": entry.size,
        "lines": entry.lines,
        "content": content,
    }


@router.get("/context/retrieve", summary="Retrieve relevant code for a query")
async def retrieve(
    container: ContainerDep,
    query: str = Query(min_length=1, max_length=2000),
    top_k: int = Query(default=8, ge=1, le=25),
) -> dict[str, Any]:
    """Rank workspace excerpts against a query."""
    await container.workspace.ensure_built()
    hits = container.workspace.search(query, top_k=top_k)
    return {
        "query": query,
        "chunks": [
            {
                "id": h.chunk.id,
                "path": h.chunk.path,
                "language": h.chunk.language,
                "start_line": h.chunk.start_line,
                "end_line": h.chunk.end_line,
                "score": h.score,
                "coverage": h.coverage,
                "content": h.chunk.content,
            }
            for h in hits
        ],
    }


class RunCodeBody(BaseModel):
    """Code to execute."""

    language: str = Field(min_length=1, max_length=32)
    code: str = Field(min_length=1, max_length=100_000)
    stdin: str = Field(default="", max_length=100_000)


@router.get("/execution", summary="Runner status")
async def execution_status(container: ContainerDep) -> dict[str, Any]:
    """Whether the runner is on and which languages it supports."""
    return {
        "enabled": container.runner.enabled,
        "languages": container.runner.languages(),
        "timeout_seconds": container.settings.execution.timeout_seconds,
    }


@router.post("/execution/run", summary="Run code locally")
async def run_code(body: RunCodeBody, container: ContainerDep) -> dict[str, Any]:
    """Execute a short program with a timeout and return its output."""
    result = await container.runner.run(body.language, body.code, body.stdin)
    return {
        "status": result.status,
        "language": result.language,
        "stdout": result.stdout,
        "stderr": result.stderr,
        "exit_code": result.exit_code,
        "duration_ms": result.duration_ms,
    }


@router.get("/agents/stats", summary="Agent run statistics")
async def agent_stats(container: ContainerDep) -> dict[str, Any]:
    """Aggregate run counts, latencies and verdicts across sessions."""
    return container.sessions.stats()
