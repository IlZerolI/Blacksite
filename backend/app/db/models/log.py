"""Log analysis ORM models.

A ``LogImport`` describes one ingestion run (file, encoding, format, counts and
warnings). ``LogRecord`` stores the normalized representation of a single
imported line/entry, preserving the original text and any fields that could not
be normalized.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
)
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utc_now
from app.db.models.enums import LogSeverity
from app.db.models.investigation import Investigation


def _new_id() -> str:
    return str(uuid.uuid4())


def _enum_column(enum_type, name: str):  # type: ignore[no-untyped-def]
    return SAEnum(
        enum_type,
        native_enum=False,
        validate_strings=True,
        values_callable=lambda enum: [member.value for member in enum],
        name=name,
    )


class LogImport(Base):
    __tablename__ = "log_imports"
    __table_args__ = (
        Index("ix_log_imports_investigation_id", "investigation_id"),
        Index("ix_log_imports_started_at", "started_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    investigation_id: Mapped[str] = mapped_column(
        ForeignKey("investigations.id", ondelete="CASCADE"), nullable=False
    )

    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_size: Mapped[int] = mapped_column(BigInteger, nullable=False)
    encoding: Mapped[str] = mapped_column(String(32), nullable=False, default="utf-8")
    detected_format: Mapped[str] = mapped_column(String(32), nullable=False, default="text")
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)

    total_records: Mapped[int] = mapped_column(nullable=False, default=0)
    imported_records: Mapped[int] = mapped_column(nullable=False, default=0)
    failed_records: Mapped[int] = mapped_column(nullable=False, default=0)
    warnings: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)

    status: Mapped[str] = mapped_column(String(16), nullable=False, default="completed")
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )

    investigation: Mapped[Investigation] = relationship(lazy="selectin")
    records: Mapped[list[LogRecord]] = relationship(
        back_populates="import_batch",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class LogRecord(Base):
    __tablename__ = "log_records"
    __table_args__ = (
        Index("ix_log_records_investigation_id", "investigation_id"),
        Index("ix_log_records_import_id", "import_id"),
        Index("ix_log_records_timestamp", "timestamp"),
        Index("ix_log_records_severity", "severity"),
        Index("ix_log_records_source", "source"),
        Index("ix_log_records_host", "host"),
        Index("ix_log_records_created_at", "created_at"),
        Index("ix_log_records_investigation_timestamp", "investigation_id", "timestamp"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    investigation_id: Mapped[str] = mapped_column(
        ForeignKey("investigations.id", ondelete="CASCADE"), nullable=False
    )
    import_id: Mapped[str] = mapped_column(
        ForeignKey("log_imports.id", ondelete="CASCADE"), nullable=False
    )

    timestamp: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )
    severity: Mapped[LogSeverity] = mapped_column(
        _enum_column(LogSeverity, "log_severity"),
        nullable=False,
        default=LogSeverity.UNKNOWN,
    )
    source: Mapped[str] = mapped_column(String(300), nullable=False, default="")
    host: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    application: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    category: Mapped[str] = mapped_column(String(80), nullable=False, default="general")
    message: Mapped[str] = mapped_column(Text, nullable=False, default="")

    original_record: Mapped[str] = mapped_column(Text, nullable=False, default="")
    parsed_fields: Mapped[dict[str, Any]] = mapped_column(
        JSON, nullable=False, default=dict
    )

    converted_event_id: Mapped[str | None] = mapped_column(String(36), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )

    investigation: Mapped[Investigation] = relationship(lazy="selectin")
    import_batch: Mapped[LogImport] = relationship(back_populates="records", lazy="selectin")
