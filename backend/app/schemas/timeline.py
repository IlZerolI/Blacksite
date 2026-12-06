"""Pydantic schemas for the investigation timeline.

Events in BLACKSITE always carry a required ``occurred_at`` timestamp, so a
timeline entry can never be undated. Incomplete or implausible timestamps are
rejected when the event is written rather than fixed up later.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.event import EventRead

TimelineBucketWidth = Literal["hour", "day", "week", "month"]
TimelineBucketRequest = Literal["auto", "hour", "day", "week", "month"]

#: Widest window the timeline will return in one response. The client narrows
#: the range; a larger match count is reported rather than silently dropped.
MAX_TIMELINE_EVENTS = 2000


class TimelineBucket(BaseModel):
    """A count for one time bucket. ``key`` is a stable, sortable label."""

    key: str
    count: int


class TimelineResponse(BaseModel):
    events: list[EventRead]
    total: int
    returned: int
    truncated: bool
    range_start: datetime | None = None
    range_end: datetime | None = None
    bucket: TimelineBucketWidth
    buckets: list[TimelineBucket] = Field(default_factory=list)
    #: Events whose occurred_at is missing cannot exist in the schema; reported
    #: explicitly so the interface never has to guess.
    undated: int = 0

    @field_validator("range_start", "range_end")
    @classmethod
    def _as_utc(cls, value: datetime | None) -> datetime | None:
        if value is None:
            return None
        if value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value.astimezone(UTC)


__all__ = [
    "MAX_TIMELINE_EVENTS",
    "TimelineBucket",
    "TimelineBucketRequest",
    "TimelineBucketWidth",
    "TimelineResponse",
]
