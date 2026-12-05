"""Model provider introspection and credential verification."""

from __future__ import annotations

import time
from typing import Any

import httpx
from fastapi import APIRouter

from codepilot.api.deps import ContainerDep, LLMRegistryDep
from codepilot.api.schemas.providers import (
    ProviderListResponse,
    ProviderSummary,
    ProviderVerificationResponse,
)
from codepilot.errors import NotFoundError

router = APIRouter(prefix="/v1", tags=["providers"])


@router.get(
    "/providers",
    response_model=ProviderListResponse,
    summary="List model providers",
    description="Reports which providers are configured and their default models.",
)
async def list_providers(
    registry: LLMRegistryDep,
    container: ContainerDep,
) -> ProviderListResponse:
    """Return the provider catalogue without secrets."""
    records = registry.describe()
    effective = container.pipeline.resolve_provider(None).value
    return ProviderListResponse(
        default_provider=registry.default_provider.value,
        effective_provider=effective,
        providers=[
            ProviderSummary(
                id=record.id.value,
                configured=record.configured,
                default_model=record.default_model,
                local=record.id.value == "ollama",
            )
            for record in records
        ],
    )


@router.post(
    "/providers/{provider_id}/verify",
    response_model=ProviderVerificationResponse,
    summary="Verify provider credentials",
    description=(
        "Performs one cheap authenticated request against the provider and "
        "returns 200 when the credentials work. 404 when unconfigured. "
        "Upstream failures surface the standard error envelope."
    ),
)
async def verify_provider(
    provider_id: str,
    registry: LLMRegistryDep,
) -> ProviderVerificationResponse:
    """Verify one provider's credentials."""
    parsed = registry.parse(provider_id)
    if not registry.is_configured(parsed):
        raise NotFoundError(f"provider '{provider_id}' is not configured")
    started = time.perf_counter()
    await registry.verify(parsed)
    latency_ms = (time.perf_counter() - started) * 1000
    return ProviderVerificationResponse(
        provider_id=parsed.value,
        latency_ms=round(latency_ms, 2),
    )


@router.get(
    "/providers/ollama/models",
    summary="List local Ollama models",
    description="Reports whether the local Ollama runtime is reachable and which models it has.",
)
async def ollama_models(container: ContainerDep) -> dict[str, Any]:
    """Query the Ollama runtime's model list."""
    base = (container.settings.llm.ollama.base_url or "http://localhost:11434/v1").rstrip("/")
    root = base[:-3] if base.endswith("/v1") else base
    try:
        async with httpx.AsyncClient(timeout=2.5) as client:
            response = await client.get(f"{root}/api/tags")
            response.raise_for_status()
            data = response.json()
    except (httpx.HTTPError, ValueError) as error:
        return {"reachable": False, "base_url": root, "models": [], "error": str(error)[:200]}
    models = [
        {
            "name": item.get("name"),
            "size": item.get("size"),
            "parameter_size": (item.get("details") or {}).get("parameter_size"),
            "family": (item.get("details") or {}).get("family"),
        }
        for item in data.get("models", [])
        if item.get("name")
    ]
    return {"reachable": True, "base_url": root, "models": models}
