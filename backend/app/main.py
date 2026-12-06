"""FastAPI application factory."""

from __future__ import annotations

import os
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import __version__
from app.api.routes import (
    correlation,
    events,
    evidence,
    health,
    investigations,
    logs,
    network,
    reports,
    system,
    timeline,
)
from app.core.config import API_VERSION, APP_NAME, Settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging, get_logger
from app.core.middleware import RequestContextMiddleware
from app.db.init_db import bootstrap_database
from app.db.session import create_engine_for

logger = get_logger(__name__)


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build the BLACKSITE backend application."""
    settings = settings or Settings()
    configure_logging(settings.log_level, settings.log_format)
    engine = create_engine_for(settings)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        report = bootstrap_database(engine)
        if not report.connected:  # pragma: no cover - hard environment failure
            logger.error("starting with an unavailable database: %s", report.error)
        logger.info(
            "%s %s backend listening on http://%s:%s (%s)",
            APP_NAME,
            __version__,
            settings.api_host,
            settings.api_port,
            settings.environment,
        )
        try:
            yield
        finally:
            engine.dispose()
            logger.info("%s backend shut down", APP_NAME)

    app = FastAPI(
        title=f"{APP_NAME} API",
        description="Local investigation workspace backend.",
        version=__version__,
        lifespan=lifespan,
        docs_url="/api/docs",
        redoc_url=None,
        openapi_url="/api/openapi.json",
    )

    app.state.settings = settings
    app.state.engine = engine
    app.state.started_monotonic = time.monotonic()
    app.state.started_at_iso = datetime.now(UTC).isoformat(timespec="seconds")
    app.state.desktop_shell = os.environ.get("BLACKSITE_DESKTOP_SHELL", "browser")

    app.add_middleware(RequestContextMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Accept", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
        max_age=600,
    )
    register_exception_handlers(app)

    app.include_router(health.router, prefix="/api")
    app.include_router(system.router, prefix="/api")
    app.include_router(investigations.router, prefix="/api")
    app.include_router(events.router, prefix="/api")
    app.include_router(events.scoped_router, prefix="/api")
    app.include_router(timeline.router, prefix="/api")
    app.include_router(evidence.router, prefix="/api")
    app.include_router(evidence.scoped_router, prefix="/api")
    app.include_router(logs.router, prefix="/api")
    app.include_router(network.router, prefix="/api")
    app.include_router(correlation.router, prefix="/api")
    app.include_router(reports.router, prefix="/api")
    app.include_router(reports.router, prefix="/api")

    @app.get("/api", include_in_schema=False)
    def api_root() -> JSONResponse:
        return JSONResponse(
            {
                "name": f"{APP_NAME} API",
                "version": __version__,
                "api_version": API_VERSION,
                "docs": "/api/docs",
            }
        )

    return app
