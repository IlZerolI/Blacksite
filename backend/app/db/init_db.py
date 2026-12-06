"""Database initialisation and inspection.

``init_database`` creates the schema and records the schema version. It is
idempotent so the backend can start repeatedly against an existing workspace.
``inspect_database`` performs a real round-trip to SQLite and reports the
result the UI displays.
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field

from sqlalchemy import Engine, inspect, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.logging import get_logger
from app.db.base import Base, utc_now
from app.db.models import AppMetadata
from app.db.session import create_engine_for

logger = get_logger(__name__)

SCHEMA_VERSION = "0001"
SCHEMA_VERSION_KEY = "schema.version"
INITIALIZED_AT_KEY = "schema.initialized_at"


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
    """Create missing tables and seed schema metadata."""
    Base.metadata.create_all(engine)

    with Session(engine) as session:
        version_row = session.get(AppMetadata, SCHEMA_VERSION_KEY)
        if version_row is None:
            session.add(AppMetadata(key=SCHEMA_VERSION_KEY, value=SCHEMA_VERSION))
            session.add(
                AppMetadata(key=INITIALIZED_AT_KEY, value=utc_now().isoformat())
            )
            session.commit()
            logger.info("initialised database schema version %s", SCHEMA_VERSION)
        elif version_row.value != SCHEMA_VERSION:
            logger.warning(
                "database schema version %s differs from application version %s",
                version_row.value,
                SCHEMA_VERSION,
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


def build_engine(settings) -> Engine:  # type: ignore[no-untyped-def]
    """Convenience wrapper used by scripts and tests."""
    return create_engine_for(settings)
