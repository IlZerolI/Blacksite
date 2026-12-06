"""Event management endpoints.

Events are created through their investigation (``POST
/api/investigations/{id}/events``) so an event can never be written without a
real parent record. Event identifiers are globally unique, so single-event
operations are not scoped by investigation; the investigation of an existing
event is immutable.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query, Response, status

from app.api.deps import SessionDep
from app.db.models.enums import (
    EVENT_SORTABLE_FIELDS,
    EventCategory,
    EventConfidence,
    EventSeverity,
    EventSourceType,
)
from app.schemas.event import (
    MAX_TAGS,
    EventCreate,
    EventListResponse,
    EventRead,
    EventStatsResponse,
    EventUpdate,
)
from app.schemas.investigation import DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE
from app.services import events as service

router = APIRouter(prefix="/events", tags=["events"])
scoped_router = APIRouter(
    prefix="/investigations/{investigation_id}/events", tags=["events"]
)

InvestigationId = Annotated[str, Path(min_length=1, max_length=64, description="Investigation id")]
EventId = Annotated[str, Path(min_length=1, max_length=64, description="Event id")]


@dataclass(slots=True)
class EventQuery:
    search: str | None = None
    category: EventCategory | None = None
    event_type: str | None = None
    severity: EventSeverity | None = None
    confidence: EventConfidence | None = None
    source_type: EventSourceType | None = None
    tags: list[str] | None = None
    occurred_from: datetime | None = None
    occurred_to: datetime | None = None
    investigation_id: str | None = None
    sort: str = "occurred_at"
    order: Literal["asc", "desc"] = "desc"
    page: int = 1
    page_size: int = DEFAULT_PAGE_SIZE


def event_query_params(
    search: Annotated[str | None, Query(max_length=200)] = None,
    category: Annotated[EventCategory | None, Query()] = None,
    event_type: Annotated[str | None, Query(max_length=80)] = None,
    severity: Annotated[EventSeverity | None, Query()] = None,
    confidence: Annotated[EventConfidence | None, Query()] = None,
    source_type: Annotated[EventSourceType | None, Query()] = None,
    tag: Annotated[
        list[str] | None,
        Query(alias="tag", max_length=MAX_TAGS, description="Repeat to match any tag"),
    ] = None,
    occurred_from: Annotated[datetime | None, Query()] = None,
    occurred_to: Annotated[datetime | None, Query()] = None,
    investigation_filter: Annotated[
        str | None, Query(alias="investigation_id", max_length=64)
    ] = None,
    sort: Annotated[
        Literal["occurred_at", "created_at", "updated_at", "severity"], Query()
    ] = "occurred_at",
    order: Annotated[Literal["asc", "desc"], Query()] = "desc",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=MAX_PAGE_SIZE)] = DEFAULT_PAGE_SIZE,
) -> EventQuery:
    assert sort in EVENT_SORTABLE_FIELDS
    return EventQuery(
        search=search,
        category=category,
        event_type=event_type,
        severity=severity,
        confidence=confidence,
        source_type=source_type,
        tags=tag,
        occurred_from=occurred_from,
        occurred_to=occurred_to,
        investigation_id=investigation_filter,
        sort=sort,
        order=order,
        page=page,
        page_size=page_size,
    )


EventQueryDep = Annotated[EventQuery, Depends(event_query_params)]


def _to_list_response(
    items, total: int, page: int, page_size: int  # type: ignore[no-untyped-def]
) -> EventListResponse:
    return EventListResponse(
        items=[EventRead.from_event(item) for item in items],
        page=page,
        page_size=page_size,
        total=total,
        total_pages=(total + page_size - 1) // page_size,
    )


def _list(session, params: EventQuery, investigation_id: str | None):  # type: ignore[no-untyped-def]
    items, total = service.list_events(
        session,
        investigation_id=investigation_id,
        search=params.search,
        category=params.category,
        event_type=params.event_type,
        severity=params.severity,
        confidence=params.confidence,
        source_type=params.source_type,
        tags=params.tags,
        occurred_from=params.occurred_from,
        occurred_to=params.occurred_to,
        sort=params.sort,
        order=params.order,
        page=params.page,
        page_size=params.page_size,
    )
    return _to_list_response(items, total, params.page, params.page_size)


@router.get(
    "/stats",
    response_model=EventStatsResponse,
    summary="Event counts for workspace summaries",
)
def event_stats(
    session: SessionDep,
    investigation_id: Annotated[str | None, Query(max_length=64)] = None,
) -> EventStatsResponse:
    return service.event_stats(session, investigation_id=investigation_id)


@router.get("", response_model=EventListResponse, summary="List events")
def list_events(session: SessionDep, params: EventQueryDep) -> EventListResponse:
    return _list(session, params, params.investigation_id)


@router.get(
    "/{event_id}",
    response_model=EventRead,
    summary="Retrieve an event with its investigation",
)
def get_event(event_id: EventId, session: SessionDep) -> EventRead:
    return EventRead.from_event(service.require_event(session, event_id))


@router.patch("/{event_id}", response_model=EventRead, summary="Update an event")
def update_event(
    event_id: EventId, payload: EventUpdate, session: SessionDep
) -> EventRead:
    event = service.require_event(session, event_id)
    return EventRead.from_event(service.update_event(session, event, payload))


@router.delete(
    "/{event_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Permanently delete an event",
)
def delete_event(event_id: EventId, session: SessionDep) -> Response:
    event = service.require_event(session, event_id)
    service.delete_event(session, event)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@scoped_router.get("", response_model=EventListResponse, summary="List investigation events")
def list_investigation_events(
    investigation_id: InvestigationId,
    session: SessionDep,
    params: EventQueryDep,
) -> EventListResponse:
    service.require_investigation(session, investigation_id)
    return _list(session, params, investigation_id)


@scoped_router.post(
    "",
    response_model=EventRead,
    status_code=status.HTTP_201_CREATED,
    summary="Record an event in an investigation",
)
def create_investigation_event(
    investigation_id: InvestigationId,
    payload: EventCreate,
    session: SessionDep,
) -> EventRead:
    investigation = service.require_investigation(session, investigation_id)
    return EventRead.from_event(service.create_event(session, investigation, payload))
