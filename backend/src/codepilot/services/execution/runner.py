"""Local code runner used by the Run buttons.

Code runs in a fresh temporary directory, in a separate process, with a hard
wall-clock timeout and capped output. This is a developer-workstation runner,
not a security boundary: it is disabled in production unless explicitly
enabled (see ``ExecutionSettings``), where a container sandbox should be used.
"""

from __future__ import annotations

import asyncio
import os
import shutil
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from codepilot.errors import CodePilotError, InvalidRequestError

RunStatus = Literal["passed", "failed", "error", "timeout"]


class ExecutionDisabledError(CodePilotError):
    """The runner is switched off in this environment."""

    code = "execution_disabled"
    http_status = 403


@dataclass(frozen=True)
class RunResult:
    """Outcome of one run."""

    status: RunStatus
    language: str
    stdout: str
    stderr: str
    exit_code: int | None
    duration_ms: float


@dataclass(frozen=True)
class _Toolchain:
    filename: str
    command: list[str]


class CodeRunner:
    """Runs short Python and JavaScript programs."""

    def __init__(self, *, enabled: bool, timeout_seconds: float, max_output_bytes: int) -> None:
        """Bind runner limits."""
        self._enabled = enabled
        self._timeout = timeout_seconds
        self._max_output = max_output_bytes

    @property
    def enabled(self) -> bool:
        """Whether the runner accepts work."""
        return self._enabled

    def languages(self) -> list[str]:
        """Languages whose toolchain is present on this machine."""
        available = ["python"]
        if shutil.which("node"):
            available.append("javascript")
        return available

    async def run(self, language: str, code: str, stdin: str = "") -> RunResult:
        """Execute code and capture its output.

        Raises:
            ExecutionDisabledError: The runner is disabled.
            InvalidRequestError: Unsupported language or empty program.
        """
        if not self._enabled:
            raise ExecutionDisabledError("code execution is disabled in this environment")
        if not code.strip():
            raise InvalidRequestError("code must not be empty")
        toolchain = self._toolchain(language)
        return await asyncio.to_thread(self._run_sync, language, toolchain, code, stdin)

    def _toolchain(self, language: str) -> _Toolchain:
        normalized = language.lower()
        if normalized in {"python", "py", "python3"}:
            return _Toolchain("main.py", [sys.executable, "-I", "-X", "utf8", "main.py"])
        if normalized in {"javascript", "js", "node"}:
            node = shutil.which("node")
            if node is None:
                raise InvalidRequestError("Node.js is not installed on the server")
            return _Toolchain("main.js", [node, "main.js"])
        raise InvalidRequestError(f"language '{language}' is not supported by the local runner")

    def _run_sync(self, language: str, toolchain: _Toolchain, code: str, stdin: str) -> RunResult:
        started = time.perf_counter()
        with tempfile.TemporaryDirectory(prefix="codepilot-run-") as workdir:
            Path(workdir, toolchain.filename).write_text(code, encoding="utf-8")
            env = {
                key: value
                for key, value in os.environ.items()
                if key.upper() in {"PATH", "SYSTEMROOT", "TEMP", "TMP", "HOME", "USERPROFILE"}
            }
            env["PYTHONIOENCODING"] = "utf-8"
            try:
                completed = subprocess.run(  # noqa: S603 - fixed argv, no shell
                    toolchain.command,
                    cwd=workdir,
                    input=stdin.encode("utf-8"),
                    capture_output=True,
                    timeout=self._timeout,
                    env=env,
                    check=False,
                )
            except subprocess.TimeoutExpired as expired:
                return RunResult(
                    status="timeout",
                    language=language,
                    stdout=self._decode(expired.stdout),
                    stderr=f"Timed out after {self._timeout:g}s",
                    exit_code=None,
                    duration_ms=round((time.perf_counter() - started) * 1000, 1),
                )
        status: RunStatus = "passed" if completed.returncode == 0 else "failed"
        return RunResult(
            status=status,
            language=language,
            stdout=self._decode(completed.stdout),
            stderr=self._decode(completed.stderr),
            exit_code=completed.returncode,
            duration_ms=round((time.perf_counter() - started) * 1000, 1),
        )

    def _decode(self, data: bytes | str | None) -> str:
        if data is None:
            return ""
        raw = data if isinstance(data, bytes) else data.encode("utf-8")
        text = raw[: self._max_output].decode("utf-8", errors="replace")
        if len(raw) > self._max_output:
            text += "\n… output truncated"
        return text
