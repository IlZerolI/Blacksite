"""Pydantic schemas for investigation management."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.db.models.enums import (
    SORTABLE_FIELDS,
    InvestigationPriority,
    InvestigationStatus,
)

TITLE_MAX = 200
DESCRIPTION_MAX = 5000
DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100


def _as_utc(value: datetime | None) -> datetime | None:
    """SQLite returns naive datetimes; treat stored values as UTC."""
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


class InvestigationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Annotated[str, Field(min_length=1, max_length=TITLE_MAX)]
    description: Annotated[str, Field(max_length=DESCRIPTION_MAX)] = ""
    status: InvestigationStatus = InvestigationStatus.OPEN
    priority: InvestigationPriority = InvestigationPriority.MEDIUM

    @field_validator("title", "description", mode="before")
    @classmethod
    def _strip_text(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value


class InvestigationUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Annotated[str, Field(min_length=1, max_length=TITLE_MAX)] | None = None
    description: Annotated[str, Field(max_length=DESCRIPTION_MAX)] | None = None
    status: InvestigationStatus | None = None
    priority: InvestigationPriority | None = None

    @field_validator("title", "description", mode="before")
    @classmethod
    def _strip_text(cls, value: object) -> object:
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode="after")
    def _require_at_least_one_field(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        for field in ("title", "description", "status", "priority"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"Field '{field}' cannot be null.")
        return self


class InvestigationRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    description: str
    status: InvestigationStatus
    priority: InvestigationPriority
    created_at: datetime
    updated_at: datetime
    archived_at: datetime | None = None

    @field_validator("created_at", "updated_at", "archived_at")
    @classmethod
    def _normalise_timestamp(cls, value: datetime | None) -> datetime | None:
        return _as_utc(value)


class InvestigationListResponse(BaseModel):
    items: list[InvestigationRead]
    page: int
    page_size: int
    total: int
    total_pages: int


class InvestigationStatsResponse(BaseModel):
    total: int
    archived: int
    open: int
    active: int
    paused: int
    closed: int


__all__ = [
    "DEFAULT_PAGE_SIZE",
    "MAX_PAGE_SIZE",
    "SORTABLE_FIELDS",
    "InvestigationCreate",
    "InvestigationListResponse",
    "InvestigationRead",
    "InvestigationStatsResponse",
    "InvestigationUpdate",
]
