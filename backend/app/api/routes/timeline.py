"""Timeline endpoint.

The timeline consumes the same event records and filters as the Event
Explorer; it adds explicit range bounds, chronological ordering and density
buckets. There is no separate timeline store, so a timeline can never show a
record that does not exist as an event.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query

from app.api.deps import SessionDep
from app.db.models.enums import (
    EventCategory,
    EventConfidence,
    EventSeverity,
    EventSourceType,
)
from app.schemas.timeline import (
    MAX_TIMELINE_EVENTS,
    TimelineBucketRequest,
    TimelineResponse,
)
from app.services import events as event_service
from app.services import timeline as service

router = APIRouter(prefix="/timeline", tags=["timeline"])


@dataclass(slots=True)
class TimelineQuery:
    investigation_id: str | None = None
    search: str | None = None
    category: EventCategory | None = None
    event_type: str | None = None
    severity: EventSeverity | None = None
    confidence: EventConfidence | None = None
    source_type: EventSourceType | None = None
    tags: list[str] | None = None
    occurred_from: datetime | None = None
    occurred_to: datetime | None = None
    order: Literal["asc", "desc"] = "asc"
    bucket: TimelineBucketRequest = "auto"
    limit: int = 1000


def timeline_query_params(
    investigation_id: Annotated[str | None, Query(max_length=64)] = None,
    search: Annotated[str | None, Query(max_length=200)] = None,
    category: Annotated[EventCategory | None, Query()] = None,
    event_type: Annotated[str | None, Query(max_length=80)] = None,
    severity: Annotated[EventSeverity | None, Query()] = None,
    confidence: Annotated[EventConfidence | None, Query()] = None,
    source_type: Annotated[EventSourceType | None, Query()] = None,
    tag: Annotated[list[str] | None, Query(max_length=20)] = None,
    occurred_from: Annotated[datetime | None, Query()] = None,
    occurred_to: Annotated[datetime | None, Query()] = None,
    order: Annotated[Literal["asc", "desc"], Query()] = "asc",
    bucket: Annotated[
        Literal["auto", "hour", "day", "week", "month"], Query()
    ] = "auto",
    limit: Annotated[int, Query(ge=1, le=MAX_TIMELINE_EVENTS)] = 1000,
) -> TimelineQuery:
    return TimelineQuery(
        investigation_id=investigation_id,
        search=search,
        category=category,
        event_type=event_type,
        severity=severity,
        confidence=confidence,
        source_type=source_type,
        tags=tag,
        occurred_from=occurred_from,
        occurred_to=occurred_to,
        order=order,
        bucket=bucket,
        limit=limit,
    )


TimelineQueryDep = Annotated[TimelineQuery, Depends(timeline_query_params)]


@router.get("", response_model=TimelineResponse, summary="Build an event timeline")
def get_timeline(session: SessionDep, params: TimelineQueryDep) -> TimelineResponse:
    if params.investigation_id is not None:
        event_service.require_investigation(session, params.investigation_id)
    return service.build_timeline(
        session,
        investigation_id=params.investigation_id,
        search=params.search,
        category=params.category,
        event_type=params.event_type,
        severity=params.severity,
        confidence=params.confidence,
        source_type=params.source_type,
        tags=params.tags,
        occurred_from=params.occurred_from,
        occurred_to=params.occurred_to,
        order=params.order,
        bucket=params.bucket,
        limit=params.limit,
    )
