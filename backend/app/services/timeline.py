"""Timeline construction.

The timeline is a projection over real event records: the same filters used by
the Event Explorer, an explicit range, chronological ordering and density
buckets for zooming. It never invents entries and never alters event
timestamps; ordering is deterministic even when many events share a timestamp.
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models.enums import (
    EventCategory,
    EventConfidence,
    EventSeverity,
    EventSourceType,
)
from app.db.models.event import Event
from app.schemas.event import EventRead
from app.schemas.timeline import (
    MAX_TIMELINE_EVENTS,
    TimelineBucket,
    TimelineBucketWidth,
    TimelineResponse,
)
from app.services.events import build_filtered_query

#: SQLite strftime patterns. Keys sort lexicographically, which matches time.
BUCKET_FORMATS: dict[TimelineBucketWidth, str] = {
    "hour": "%Y-%m-%dT%H:00:00Z",
    "day": "%Y-%m-%d",
    "week": "%Y-W%W",
    "month": "%Y-%m",
}


def resolve_bucket(
    requested: TimelineBucketWidth | Literal["auto"],
    start: datetime | None,
    end: datetime | None,
) -> TimelineBucketWidth:
    """Pick a readable bucket width for the range when ``auto`` is requested."""
    if requested != "auto":
        return requested
    if start is None or end is None:
        return "month"
    span_days = (end - start).total_seconds() / 86400
    if span_days <= 2:
        return "hour"
    if span_days <= 62:
        return "day"
    if span_days <= 400:
        return "week"
    return "month"


def build_timeline(
    session: Session,
    *,
    investigation_id: str | None = None,
    search: str | None = None,
    category: EventCategory | None = None,
    event_type: str | None = None,
    severity: EventSeverity | None = None,
    confidence: EventConfidence | None = None,
    source_type: EventSourceType | None = None,
    tags: list[str] | None = None,
    occurred_from: datetime | None = None,
    occurred_to: datetime | None = None,
    order: Literal["asc", "desc"] = "asc",
    bucket: Literal["auto", "hour", "day", "week", "month"] = "auto",
    limit: int = 1000,
) -> TimelineResponse:
    statement = build_filtered_query(
        investigation_id=investigation_id,
        search=search,
        category=category,
        event_type=event_type,
        severity=severity,
        confidence=confidence,
        source_type=source_type,
        tags=tags,
        occurred_from=occurred_from,
        occurred_to=occurred_to,
    )
    subquery = statement.subquery()

    total = (
        session.scalar(select(func.count()).select_from(subquery)) or 0
    )
    range_start, range_end = session.execute(
        select(func.min(subquery.c.occurred_at), func.max(subquery.c.occurred_at))
    ).one()

    width = resolve_bucket(bucket, range_start, range_end)
    pattern = BUCKET_FORMATS[width]
    key_expression = func.strftime(pattern, subquery.c.occurred_at)
    bucket_rows = session.execute(
        select(key_expression, func.count())
        .select_from(subquery)
        .group_by(key_expression)
        .order_by(key_expression.asc())
    ).all()

    bounded_limit = max(1, min(limit, MAX_TIMELINE_EVENTS))
    column = Event.occurred_at.asc() if order == "asc" else Event.occurred_at.desc()
    events = list(
        session.scalars(
            statement.order_by(column, Event.id.asc()).limit(bounded_limit)
        ).unique()
    )

    return TimelineResponse(
        events=[EventRead.from_event(event) for event in events],
        total=int(total),
        returned=len(events),
        truncated=int(total) > len(events),
        range_start=range_start,
        range_end=range_end,
        bucket=width,
        buckets=[
            TimelineBucket(key=str(key), count=int(count))
            for key, count in bucket_rows
            if key is not None
        ],
        undated=0,
    )


__all__ = ["build_timeline", "resolve_bucket"]
