"""Composition root: constructs and owns long-lived resources.

Nothing in this project imports a global singleton. The container is created
once during application startup and injected downward through FastAPI
dependencies or explicit constructor arguments.
"""

from __future__ import annotations

import asyncio
import time

import structlog

from codepilot import __version__
from codepilot.config.settings import Settings
from codepilot.db.engine import Database
from codepilot.llm.registry import ProviderRegistry
from codepilot.services.agents import AgentPipeline
from codepilot.services.execution import CodeRunner
from codepilot.services.health import HealthService, PostgresProbe, QdrantProbe
from codepilot.services.sessions import SessionStore
from codepilot.services.workspace import WorkspaceIndex
from codepilot.vector_db.client import QdrantDatabase

logger = structlog.get_logger(__name__)


class AppContainer:
    """Owns every process-scoped resource.

    Attributes are exposed as read-only properties so that consumers cannot
    replace infrastructure after startup.
    """

    def __init__(self, settings: Settings) -> None:
        """Create infrastructure clients without opening network connections."""
        self._settings = settings
        self._started_at = time.monotonic()
        self._database = Database(settings.database)
        self._vector_db = QdrantDatabase(settings.vector_db)
        self._llm_registry = ProviderRegistry(settings.llm)
        self._workspace = WorkspaceIndex(
            settings.workspace.resolved_root(),
            max_file_bytes=settings.workspace.max_file_bytes,
            max_files=settings.workspace.max_files,
        )
        self._sessions = SessionStore(
            None
            if settings.environment.value == "test"
            else settings.storage.data_dir / "sessions.json",
        )
        self._runner = CodeRunner(
            enabled=settings.execution_enabled,
            timeout_seconds=settings.execution.timeout_seconds,
            max_output_bytes=settings.execution.max_output_bytes,
        )
        self._pipeline = AgentPipeline(self._llm_registry, self._workspace)
        self._health_service = HealthService(
            probes=(
                PostgresProbe(self._database),
                QdrantProbe(self._vector_db),
            ),
            version=__version__,
            environment=settings.environment.value,
            timeout_seconds=settings.server.health_timeout_seconds,
            started_at=self._started_at,
        )

    @property
    def settings(self) -> Settings:
        """Resolved application settings."""
        return self._settings

    @property
    def database(self) -> Database:
        """PostgreSQL engine owner."""
        return self._database

    @property
    def vector_db(self) -> QdrantDatabase:
        """Qdrant client owner."""
        return self._vector_db

    @property
    def llm_registry(self) -> ProviderRegistry:
        """Ownership of configured LLM providers."""
        return self._llm_registry

    @property
    def workspace(self) -> WorkspaceIndex:
        """Local workspace index used for retrieval and browsing."""
        return self._workspace

    @property
    def sessions(self) -> SessionStore:
        """Chat session store."""
        return self._sessions

    @property
    def runner(self) -> CodeRunner:
        """Local code runner."""
        return self._runner

    @property
    def pipeline(self) -> AgentPipeline:
        """Context → Solver → Reviewer pipeline."""
        return self._pipeline

    @property
    def health_service(self) -> HealthService:
        """Readiness service used by the health router."""
        return self._health_service

    async def startup(self) -> None:
        """Log startup; resource creation happens eagerly but performs no I/O."""
        logger.info(
            "application_starting",
            version=__version__,
            environment=self._settings.environment.value,
        )

    async def shutdown(self) -> None:
        """Release infrastructure resources, tolerating individual failures."""
        results = await asyncio.gather(
            self._database.dispose(),
            self._vector_db.close(),
            self._llm_registry.close(),
            return_exceptions=True,
        )
        for result in results:
            if isinstance(result, BaseException):
                logger.warning("shutdown_step_failed", error=str(result))
        logger.info("application_stopped")
