"""Versioned schema migrations.

BLACKSITE keeps its migrations in-process instead of adding a migration
framework: each migration is a small, ordered, idempotent step recorded in the
``schema_migrations`` table. Existing workspaces created by Phase 1 (schema
``0001``) are baselined automatically.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from sqlalchemy import Engine, String, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.core.logging import get_logger
from app.db.base import Base, utc_now
from app.db.models import (
    AppMetadata,
    Event,
    EventTag,
    Evidence,
    EvidenceTag,
    Investigation,
    LogImport,
    LogRecord,
    NetworkDataset,
    NetworkRecord,
)

logger = get_logger(__name__)

SCHEMA_VERSION = "0008"
SCHEMA_VERSION_KEY = "schema.version"
INITIALIZED_AT_KEY = "schema.initialized_at"


class SchemaMigration(Base):
    """Applied migration ledger."""

    __tablename__ = "schema_migrations"

    version: Mapped[str] = mapped_column(String(16), primary_key=True)
    description: Mapped[str] = mapped_column(String(200), nullable=False)


@dataclass(frozen=True, slots=True)
class Migration:
    version: str
    description: str
    apply: Callable[[Engine], None]


def _apply_0001(engine: Engine) -> None:
    AppMetadata.__table__.create(engine, checkfirst=True)


def _apply_0002(engine: Engine) -> None:
    Investigation.__table__.create(engine, checkfirst=True)


def _apply_0003(engine: Engine) -> None:
    Event.__table__.create(engine, checkfirst=True)
    EventTag.__table__.create(engine, checkfirst=True)


def _apply_0004(engine: Engine) -> None:
    Evidence.__table__.create(engine, checkfirst=True)
    EvidenceTag.__table__.create(engine, checkfirst=True)


def _apply_0005(engine: Engine) -> None:
    LogImport.__table__.create(engine, checkfirst=True)


def _apply_0006(engine: Engine) -> None:
    LogRecord.__table__.create(engine, checkfirst=True)


def _apply_0007(engine: Engine) -> None:
    NetworkDataset.__table__.create(engine, checkfirst=True)


def _apply_0008(engine: Engine) -> None:
    NetworkRecord.__table__.create(engine, checkfirst=True)


MIGRATIONS: tuple[Migration, ...] = (
    Migration("0001", "system metadata", _apply_0001),
    Migration("0002", "investigations", _apply_0002),
    Migration("0003", "events", _apply_0003),
    Migration("0004", "evidence", _apply_0004),
    Migration("0005", "log imports", _apply_0005),
    Migration("0006", "log records", _apply_0006),
    Migration("0007", "network datasets", _apply_0007),
    Migration("0008", "network records", _apply_0008),
)


def _read_legacy_version(engine: Engine) -> str | None:
    """Schema version written by Phase 1, if this workspace predates the ledger."""
    from sqlalchemy import inspect

    if not inspect(engine).has_table("app_metadata"):
        return None
    with Session(engine) as session:
        row = session.get(AppMetadata, SCHEMA_VERSION_KEY)
        return row.value if row else None


def run_migrations(engine: Engine) -> list[Migration]:
    """Apply pending migrations in order and return the ones that ran."""
    SchemaMigration.__table__.create(engine, checkfirst=True)

    with Session(engine) as session:
        applied = set(session.scalars(select(SchemaMigration.version)))

        if not applied:
            legacy_version = _read_legacy_version(engine)
            if legacy_version:
                # Baseline an existing Phase 1 workspace without re-running DDL.
                for migration in MIGRATIONS:
                    if migration.version <= legacy_version:
                        session.add(
                            SchemaMigration(
                                version=migration.version,
                                description=migration.description,
                            )
                        )
                        applied.add(migration.version)
                session.commit()
                logger.info(
                    "baselined existing workspace at schema version %s", legacy_version
                )

        executed: list[Migration] = []
        for migration in MIGRATIONS:
            if migration.version in applied:
                continue
            logger.info(
                "applying migration %s (%s)", migration.version, migration.description
            )
            try:
                migration.apply(engine)
            except SQLAlchemyError:
                session.rollback()
                logger.exception("migration %s failed", migration.version)
                raise
            session.add(
                SchemaMigration(
                    version=migration.version, description=migration.description
                )
            )
            session.commit()
            executed.append(migration)

        if session.get(AppMetadata, SCHEMA_VERSION_KEY) is None:
            session.add(AppMetadata(key=SCHEMA_VERSION_KEY, value=SCHEMA_VERSION))
        else:
            row = session.get(AppMetadata, SCHEMA_VERSION_KEY)
            if row is not None:
                row.value = SCHEMA_VERSION
        if session.get(AppMetadata, INITIALIZED_AT_KEY) is None:
            session.add(
                AppMetadata(key=INITIALIZED_AT_KEY, value=utc_now().isoformat())
            )
        session.commit()

    return executed
