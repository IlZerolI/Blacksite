"""SQLite engine creation and session management."""

from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.logging import get_logger

logger = get_logger(__name__)


def create_engine_for(settings: Settings) -> Engine:
    """Build a SQLite engine tuned for a single-user desktop workload."""
    settings.ensure_directories()
    url = settings.resolved_database_url

    engine = create_engine(
        url,
        echo=False,
        future=True,
        pool_pre_ping=True,
        connect_args={"check_same_thread": False, "timeout": 10},
    )

    @event.listens_for(engine, "connect")
    def _apply_pragmas(dbapi_connection, _connection_record) -> None:  # type: ignore[no-untyped-def]
        cursor = dbapi_connection.cursor()
        try:
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA journal_mode=WAL")
            cursor.execute("PRAGMA synchronous=NORMAL")
            cursor.execute("PRAGMA busy_timeout=5000")
        finally:
            cursor.close()

    logger.info("database engine ready: %s", settings.database_path)
    return engine


def get_session(engine: Engine) -> Iterator[Session]:
    """Yield a request-scoped session, rolling back on failure."""
    session = Session(engine, expire_on_commit=False)
    try:
        yield session
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()
