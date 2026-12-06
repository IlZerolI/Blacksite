"""Event ORM models.

Events always belong to an investigation. Tags are normalised into a child
table so filtering stays exact and indexable rather than matching substrings in
a serialised array.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import JSON, DateTime, ForeignKey, Index, String, Text
from sqlalchemy import Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utc_now
from app.db.models.enums import (
    EventCategory,
    EventConfidence,
    EventSeverity,
    EventSourceType,
)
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


class Event(Base):
    """A documented occurrence inside an investigation."""

    __tablename__ = "events"
    __table_args__ = (
        Index("ix_events_investigation_id", "investigation_id"),
        Index("ix_events_occurred_at", "occurred_at"),
        Index("ix_events_created_at", "created_at"),
        Index("ix_events_updated_at", "updated_at"),
        Index("ix_events_category", "category"),
        Index("ix_events_severity", "severity"),
        Index("ix_events_confidence", "confidence"),
        Index("ix_events_source_type", "source_type"),
        Index("ix_events_investigation_occurred", "investigation_id", "occurred_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    investigation_id: Mapped[str] = mapped_column(
        ForeignKey("investigations.id", ondelete="CASCADE"), nullable=False
    )

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    category: Mapped[EventCategory] = mapped_column(
        _enum_column(EventCategory, "event_category"),
        nullable=False,
        default=EventCategory.GENERAL,
    )
    event_type: Mapped[str] = mapped_column(String(80), nullable=False, default="general")
    severity: Mapped[EventSeverity] = mapped_column(
        _enum_column(EventSeverity, "event_severity"),
        nullable=False,
        default=EventSeverity.INFORMATIONAL,
    )
    confidence: Mapped[EventConfidence] = mapped_column(
        _enum_column(EventConfidence, "event_confidence"),
        nullable=False,
        default=EventConfidence.UNVERIFIED,
    )

    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now
    )

    source_type: Mapped[EventSourceType] = mapped_column(
        _enum_column(EventSourceType, "event_source_type"),
        nullable=False,
        default=EventSourceType.MANUAL,
    )
    source_name: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    source_reference: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    location: Mapped[str] = mapped_column(String(300), nullable=False, default="")

    event_metadata: Mapped[dict[str, Any]] = mapped_column(
        "metadata", JSON, nullable=False, default=dict
    )

    investigation: Mapped[Investigation] = relationship(lazy="selectin")
    tag_links: Mapped[list[EventTag]] = relationship(
        back_populates="event",
        cascade="all, delete-orphan",
        order_by="EventTag.tag",
        lazy="selectin",
    )

    @property
    def tags(self) -> list[str]:
        return [link.tag for link in self.tag_links]

    def __repr__(self) -> str:  # pragma: no cover - debugging aid
        return f"Event(id={self.id!r}, title={self.title!r}, severity={self.severity!r})"


class EventTag(Base):
    __tablename__ = "event_tags"
    __table_args__ = (Index("ix_event_tags_tag", "tag"),)

    event_id: Mapped[str] = mapped_column(
        ForeignKey("events.id", ondelete="CASCADE"), primary_key=True
    )
    tag: Mapped[str] = mapped_column(String(32), primary_key=True)

    event: Mapped[Event] = relationship(back_populates="tag_links")
