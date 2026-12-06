"""Database initialisation and inspection.

``init_database`` applies pending schema migrations and records the schema
version. It is idempotent so the backend can start repeatedly against an
existing workspace. ``inspect_database`` performs a real round-trip to SQLite
and reports the result the UI displays.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field

from sqlalchemy import Engine, inspect, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.db.migrations import (
    INITIALIZED_AT_KEY,
    SCHEMA_VERSION,
    SCHEMA_VERSION_KEY,
    run_migrations,
)
from app.db.models import AppMetadata
from app.db.session import create_engine_for

logger = get_logger(__name__)

__all__ = [
    "SCHEMA_VERSION",
    "SCHEMA_VERSION_KEY",
    "INITIALIZED_AT_KEY",
    "DatabaseReport",
    "init_database",
    "inspect_database",
    "bootstrap_database",
    "create_engine_for",
]


@dataclass(slots=True)
class DatabaseReport:
    connected: bool
    location: str
    schema_version: str | None = None
    tables: list[str] = field(default_factory=list)
    size_bytes: int = 0
    latency_ms: float = 0.0
    error: str | None = None


def init_database(engine: Engine) -> DatabaseReport:
    """Apply pending migrations and return the current database report."""
    executed = run_migrations(engine)
    if executed:
        logger.info(
            "applied %s migration(s): %s",
            len(executed),
            ", ".join(migration.version for migration in executed),
        )
    return inspect_database(engine)


def inspect_database(engine: Engine) -> DatabaseReport:
    """Verify connectivity and collect diagnostic facts about the database."""
    started = time.perf_counter()
    url = engine.url

    try:
        with Session(engine) as session:
            session.execute(text("SELECT 1")).scalar_one()
            version_row = session.get(AppMetadata, SCHEMA_VERSION_KEY)
            schema_version = version_row.value if version_row else None
        tables = sorted(inspect(engine).get_table_names())
    except SQLAlchemyError as exc:
        logger.error("database inspection failed: %s", exc)
        return DatabaseReport(
            connected=False,
            location=str(url.database or ""),
            latency_ms=round((time.perf_counter() - started) * 1000, 2),
            error=f"{type(exc).__name__}: {exc}",
        )

    location = str(url.database or "")
    size_bytes = 0
    try:
        from pathlib import Path

        path = Path(location)
        if path.is_file():
            size_bytes = path.stat().st_size
    except OSError:  # pragma: no cover - defensive
        logger.warning("could not stat database file at %s", location)

    return DatabaseReport(
        connected=True,
        location=location,
        schema_version=schema_version,
        tables=tables,
        size_bytes=size_bytes,
        latency_ms=round((time.perf_counter() - started) * 1000, 2),
    )


def bootstrap_database(engine: Engine) -> DatabaseReport:
    """Initialise and verify the database, logging the outcome."""
    report = init_database(engine)
    if report.connected:
        logger.info(
            "database ready: schema=%s tables=%s size=%sB",
            report.schema_version,
            ",".join(report.tables) or "none",
            report.size_bytes,
        )
    else:
        logger.error("database unavailable: %s", report.error)
    return report
