"""Pydantic schemas for event management."""

from __future__ import annotations

import json
import re
from datetime import UTC, datetime
from typing import Annotated, Any, Self

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.db.models.enums import (
    EVENT_SORTABLE_FIELDS,
    EventCategory,
    EventConfidence,
    EventSeverity,
    EventSourceType,
)

TITLE_MAX = 200
DESCRIPTION_MAX = 5000
EVENT_TYPE_MAX = 80
SOURCE_NAME_MAX = 200
SOURCE_REFERENCE_MAX = 500
LOCATION_MAX = 300
TAG_MAX = 32
MAX_TAGS = 20
METADATA_MAX_BYTES = 8192
METADATA_MAX_KEYS = 25
METADATA_MAX_DEPTH = 3
METADATA_KEY_MAX = 64
METADATA_STRING_MAX = 2000

EARLIEST_EVENT_YEAR = 1970
LATEST_EVENT_YEAR = 2100

TAG_PATTERN = re.compile(r"^[a-z0-9][a-z0-9 _./:-]*$")


def normalise_timestamp(value: datetime, *, field: str) -> datetime:
    """Treat naive input as UTC and reject implausible values."""
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    value = value.astimezone(UTC)
    if not EARLIEST_EVENT_YEAR <= value.year <= LATEST_EVENT_YEAR:
        raise ValueError(
            f"{field} must fall between {EARLIEST_EVENT_YEAR} and {LATEST_EVENT_YEAR}."
        )
    return value


def _validate_metadata_value(value: Any, depth: int) -> None:
    if depth > METADATA_MAX_DEPTH:
        raise ValueError(f"Metadata nesting cannot exceed {METADATA_MAX_DEPTH} levels.")
    if value is None or isinstance(value, (bool, int, float)):
        return
    if isinstance(value, str):
        if len(value) > METADATA_STRING_MAX:
            raise ValueError(
                f"Metadata string values cannot exceed {METADATA_STRING_MAX} characters."
            )
        return
    if isinstance(value, list):
        for item in value:
            _validate_metadata_value(item, depth + 1)
        return
    if isinstance(value, dict):
        for key, item in value.items():
            if not isinstance(key, str) or not key.strip():
                raise ValueError("Metadata keys must be non-empty strings.")
            if len(key) > METADATA_KEY_MAX:
                raise ValueError(
                    f"Metadata keys cannot exceed {METADATA_KEY_MAX} characters."
                )
            _validate_metadata_value(item, depth + 1)
        return
    raise ValueError("Metadata values must be JSON primitives, lists or objects.")


def validate_metadata(value: dict[str, Any]) -> dict[str, Any]:
    if len(value) > METADATA_MAX_KEYS:
        raise ValueError(f"Metadata cannot hold more than {METADATA_MAX_KEYS} keys.")
    _validate_metadata_value(value, 1)
    encoded = json.dumps(value, separators=(",", ":"), default=str)
    if len(encoded.encode("utf-8")) > METADATA_MAX_BYTES:
        raise ValueError(
            f"Metadata cannot exceed {METADATA_MAX_BYTES} bytes when serialised."
        )
    return value


def normalise_tags(value: list[str]) -> list[str]:
    normalised: list[str] = []
    seen: set[str] = set()
    for raw in value:
        tag = raw.strip().lower()
        if not tag:
            continue
        if len(tag) > TAG_MAX:
            raise ValueError(f"Tags cannot exceed {TAG_MAX} characters.")
        if not TAG_PATTERN.fullmatch(tag):
            raise ValueError(
                "Tags may use lowercase letters, numbers, spaces and . _ / : - only."
            )
        if tag not in seen:
            seen.add(tag)
            normalised.append(tag)
    if len(normalised) > MAX_TAGS:
        raise ValueError(f"An event cannot carry more than {MAX_TAGS} tags.")
    return normalised


def _strip(value: object) -> object:
    return value.strip() if isinstance(value, str) else value


class InvestigationSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str


class EventCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Annotated[str, Field(min_length=1, max_length=TITLE_MAX)]
    description: Annotated[str, Field(max_length=DESCRIPTION_MAX)] = ""
    category: EventCategory = EventCategory.GENERAL
    event_type: Annotated[str, Field(min_length=1, max_length=EVENT_TYPE_MAX)] = "general"
    occurred_at: datetime
    severity: EventSeverity = EventSeverity.INFORMATIONAL
    confidence: EventConfidence = EventConfidence.UNVERIFIED
    source_type: EventSourceType = EventSourceType.MANUAL
    source_name: Annotated[str, Field(max_length=SOURCE_NAME_MAX)] = ""
    source_reference: Annotated[str, Field(max_length=SOURCE_REFERENCE_MAX)] = ""
    location: Annotated[str, Field(max_length=LOCATION_MAX)] = ""
    tags: Annotated[list[str], Field(max_length=MAX_TAGS)] = Field(default_factory=list)
    metadata: dict[str, Any] = Field(default_factory=dict)

    @field_validator("title", "description", "event_type", "source_name", "source_reference", "location", mode="before")
    @classmethod
    def _strip_text(cls, value: object) -> object:
        return _strip(value)

    @field_validator("occurred_at")
    @classmethod
    def _valid_timestamp(cls, value: datetime) -> datetime:
        return normalise_timestamp(value, field="occurred_at")

    @field_validator("tags")
    @classmethod
    def _valid_tags(cls, value: list[str]) -> list[str]:
        return normalise_tags(value)

    @field_validator("metadata")
    @classmethod
    def _valid_metadata(cls, value: dict[str, Any]) -> dict[str, Any]:
        return validate_metadata(value)


class EventUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Annotated[str, Field(min_length=1, max_length=TITLE_MAX)] | None = None
    description: Annotated[str, Field(max_length=DESCRIPTION_MAX)] | None = None
    category: EventCategory | None = None
    event_type: Annotated[str, Field(min_length=1, max_length=EVENT_TYPE_MAX)] | None = None
    occurred_at: datetime | None = None
    severity: EventSeverity | None = None
    confidence: EventConfidence | None = None
    source_type: EventSourceType | None = None
    source_name: Annotated[str, Field(max_length=SOURCE_NAME_MAX)] | None = None
    source_reference: Annotated[str, Field(max_length=SOURCE_REFERENCE_MAX)] | None = None
    location: Annotated[str, Field(max_length=LOCATION_MAX)] | None = None
    tags: Annotated[list[str], Field(max_length=MAX_TAGS)] | None = None
    metadata: dict[str, Any] | None = None

    @field_validator("title", "description", "event_type", "source_name", "source_reference", "location", mode="before")
    @classmethod
    def _strip_text(cls, value: object) -> object:
        return _strip(value)

    @field_validator("occurred_at")
    @classmethod
    def _valid_timestamp(cls, value: datetime | None) -> datetime | None:
        return normalise_timestamp(value, field="occurred_at") if value else value

    @field_validator("tags")
    @classmethod
    def _valid_tags(cls, value: list[str] | None) -> list[str] | None:
        return normalise_tags(value) if value is not None else None

    @field_validator("metadata")
    @classmethod
    def _valid_metadata(cls, value: dict[str, Any] | None) -> dict[str, Any] | None:
        return validate_metadata(value) if value is not None else None

    @model_validator(mode="after")
    def _require_updates(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        for field in self.model_fields_set:
            if getattr(self, field) is None:
                raise ValueError(f"Field '{field}' cannot be null.")
        return self


class EventRead(BaseModel):
    """Explicitly assembled from an ORM event to map ``event_metadata`` → ``metadata``."""

    id: str
    investigation_id: str
    investigation: InvestigationSummary
    title: str
    description: str
    category: EventCategory
    event_type: str
    occurred_at: datetime
    severity: EventSeverity
    confidence: EventConfidence
    source_type: EventSourceType
    source_name: str
    source_reference: str
    location: str
    tags: list[str]
    metadata: dict[str, Any]
    created_at: datetime
    updated_at: datetime

    @field_validator("occurred_at", "created_at", "updated_at")
    @classmethod
    def _as_utc(cls, value: datetime) -> datetime:
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)

    @classmethod
    def from_event(cls, event) -> EventRead:  # type: ignore[no-untyped-def]
        return cls(
            id=event.id,
            investigation_id=event.investigation_id,
            investigation=InvestigationSummary(
                id=event.investigation_id,
                title=event.investigation.title if event.investigation else "",
            ),
            title=event.title,
            description=event.description,
            category=event.category,
            event_type=event.event_type,
            occurred_at=event.occurred_at,
            severity=event.severity,
            confidence=event.confidence,
            source_type=event.source_type,
            source_name=event.source_name,
            source_reference=event.source_reference,
            location=event.location,
            tags=event.tags,
            metadata=event.event_metadata or {},
            created_at=event.created_at,
            updated_at=event.updated_at,
        )


class EventListResponse(BaseModel):
    items: list[EventRead]
    page: int
    page_size: int
    total: int
    total_pages: int


class TagCount(BaseModel):
    tag: str
    count: int


class EventStatsResponse(BaseModel):
    total: int
    recent_7_days: int
    high: int
    critical: int
    by_severity: dict[str, int] = Field(default_factory=dict)
    by_category: dict[str, int] = Field(default_factory=dict)
    top_tags: list[TagCount] = Field(default_factory=list)


__all__ = [
    "EVENT_SORTABLE_FIELDS",
    "EventCreate",
    "EventListResponse",
    "EventRead",
    "EventStatsResponse",
    "EventUpdate",
    "MAX_TAGS",
    "TagCount",
]
