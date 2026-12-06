"""Liveness and database health endpoints."""

from __future__ import annotations

import time

from fastapi import APIRouter, Request

from app import __version__
from app.api.schemas import (
    DatabaseHealthResponse,
    DatabaseInfo,
    HealthResponse,
)
from app.core.config import API_VERSION, APP_NAME
from app.db.init_db import inspect_database

router = APIRouter(prefix="/health", tags=["health"])


@router.get("", response_model=HealthResponse, summary="Backend liveness")
def health(request: Request) -> HealthResponse:
    state = request.app.state
    return HealthResponse(
        service=APP_NAME,
        version=__version__,
        environment=state.settings.environment,
        api_version=API_VERSION,
        started_at=state.started_at_iso,
        uptime_seconds=round(time.monotonic() - state.started_monotonic, 3),
    )


@router.get(
    "/database",
    response_model=DatabaseHealthResponse,
    summary="Database connectivity",
)
def database_health(request: Request) -> DatabaseHealthResponse:
    report = inspect_database(request.app.state.engine)
    return DatabaseHealthResponse(
        status="ok" if report.connected else "degraded",
        database=DatabaseInfo(
            connected=report.connected,
            location=report.location,
            schema_version=report.schema_version,
            tables=report.tables,
            size_bytes=report.size_bytes,
            latency_ms=report.latency_ms,
            error=report.error,
        ),
    )
