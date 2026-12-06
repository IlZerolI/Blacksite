"""Database initialisation and integrity tests."""

from __future__ import annotations

from pathlib import Path

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.db.init_db import SCHEMA_VERSION, SCHEMA_VERSION_KEY, init_database, inspect_database
from app.db.models import AppMetadata
from app.db.session import create_engine_for


def test_init_creates_schema_and_seeds_metadata(settings: Settings) -> None:
    engine = create_engine_for(settings)
    report = init_database(engine)

    assert report.connected is True
    assert report.schema_version == SCHEMA_VERSION
    assert "app_metadata" in report.tables
    assert settings.database_path.exists()
    engine.dispose()


def test_init_is_idempotent(settings: Settings) -> None:
    engine = create_engine_for(settings)
    first = init_database(engine)
    second = init_database(engine)

    assert first.schema_version == second.schema_version
    assert first.tables == second.tables

    with Session(engine) as session:
        rows = session.query(AppMetadata).all()
        keys = [row.key for row in rows]
        assert keys.count(SCHEMA_VERSION_KEY) == 1
    engine.dispose()


def test_data_persists_across_engine_restarts(settings: Settings) -> None:
    engine = create_engine_for(settings)
    init_database(engine)
    with Session(engine) as session:
        session.add(AppMetadata(key="probe", value="persisted"))
        session.commit()
    engine.dispose()

    reopened = create_engine_for(settings)
    with Session(reopened) as session:
        stored = session.get(AppMetadata, "probe")
        assert stored is not None
        assert stored.value == "persisted"
    reopened.dispose()


def test_sqlite_pragmas_are_applied(settings: Settings) -> None:
    engine = create_engine_for(settings)
    init_database(engine)

    with engine.connect() as connection:
        assert connection.execute(text("PRAGMA foreign_keys")).scalar_one() == 1
        assert connection.execute(text("PRAGMA journal_mode")).scalar_one() == "wal"
        assert connection.execute(text("PRAGMA busy_timeout")).scalar_one() == 5000
    engine.dispose()


def test_inspect_reports_unavailable_database(tmp_path: Path) -> None:
    from sqlalchemy import create_engine

    broken = create_engine(f"sqlite:///{(tmp_path / 'missing' / 'db.sqlite').as_posix()}")
    report = inspect_database(broken)

    assert report.connected is False
    assert report.schema_version is None
    assert report.error
    broken.dispose()
