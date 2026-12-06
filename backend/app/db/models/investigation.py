"""Investigation ORM model."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import DateTime, Index, String, Text
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, utc_now
from app.db.models.enums import InvestigationPriority, InvestigationStatus


def _new_id() -> str:
    return str(uuid.uuid4())


class Investigation(Base):
    """A case workspace. Events, evidence and reports will attach to it later."""

    __tablename__ = "investigations"
    __table_args__ = (
        Index("ix_investigations_archived_at", "archived_at"),
        Index("ix_investigations_status", "status"),
        Index("ix_investigations_priority", "priority"),
        Index("ix_investigations_created_at", "created_at"),
        Index("ix_investigations_updated_at", "updated_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")

    status: Mapped[InvestigationStatus] = mapped_column(
        SAEnum(
            InvestigationStatus,
            native_enum=False,
            validate_strings=True,
            values_callable=lambda enum: [member.value for member in enum],
            name="investigation_status",
        ),
        nullable=False,
        default=InvestigationStatus.OPEN,
    )
    priority: Mapped[InvestigationPriority] = mapped_column(
        SAEnum(
            InvestigationPriority,
            native_enum=False,
            validate_strings=True,
            values_callable=lambda enum: [member.value for member in enum],
            name="investigation_priority",
        ),
        nullable=False,
        default=InvestigationPriority.MEDIUM,
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )
    archived_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True, default=None
    )

    @property
    def is_archived(self) -> bool:
        return self.archived_at is not None

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"Investigation(id={self.id!r}, title={self.title!r}, status={self.status!r})"
