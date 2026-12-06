"""System information endpoint used by the diagnostics view."""

from __future__ import annotations

import platform
import time

from fastapi import APIRouter, Request

from app import __version__
from app.api.schemas import (
    ConfigurationInfo,
    DatabaseInfo,
    RuntimeInfo,
    SystemInfoResponse,
)
from app.core.config import API_VERSION, APP_NAME
from app.db.init_db import inspect_database

router = APIRouter(prefix="/system", tags=["system"])


@router.get("/info", response_model=SystemInfoResponse, summary="Runtime system info")
def system_info(request: Request) -> SystemInfoResponse:
    state = request.app.state
    settings = state.settings
    report = inspect_database(state.engine)

    return SystemInfoResponse(
        name=APP_NAME,
        version=__version__,
        environment=settings.environment,
        api_version=API_VERSION,
        runtime=RuntimeInfo(
            python_version=platform.python_version(),
            platform=f"{platform.system()} {platform.release()} ({platform.machine()})",
            started_at=state.started_at_iso,
            uptime_seconds=round(time.monotonic() - state.started_monotonic, 3),
            desktop_shell=state.desktop_shell,
        ),
        configuration=ConfigurationInfo(
            host=settings.api_host,
            port=settings.api_port,
            log_level=settings.log_level,
            log_format=settings.log_format,
            data_dir=str(settings.data_dir),
            cors_origins=list(settings.cors_origins),
        ),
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
