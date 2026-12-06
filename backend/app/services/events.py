"""Event operations.

Query construction, investigation integrity checks and transaction boundaries
live here so the route layer only translates HTTP.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from sqlalchemy import Select, case, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import BadRequestError, ConflictError, NotFoundError
from app.core.logging import get_logger
from app.db.base import utc_now
from app.db.models.enums import (
    EventCategory,
    EventConfidence,
    EventSeverity,
    EventSourceType,
)
from app.db.models.event import Event, EventTag
from app.db.models.investigation import Investigation
from app.schemas.event import (
    EventCreate,
    EventStatsResponse,
    EventUpdate,
    TagCount,
)

logger = get_logger(__name__)

SEVERITY_EXPRESSION = case(
    (Event.severity == EventSeverity.CRITICAL, 5),
    (Event.severity == EventSeverity.HIGH, 4),
    (Event.severity == EventSeverity.MEDIUM, 3),
    (Event.severity == EventSeverity.LOW, 2),
    else_=1,
)

SORT_EXPRESSIONS = {
    "occurred_at": Event.occurred_at,
    "created_at": Event.created_at,
    "updated_at": Event.updated_at,
    "severity": SEVERITY_EXPRESSION,
}

RECENT_WINDOW = timedelta(days=7)


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def require_investigation(session: Session, investigation_id: str) -> Investigation:
    investigation = session.get(Investigation, investigation_id)
    if investigation is None:
        raise NotFoundError(
            f"Investigation '{investigation_id}' was not found.",
            code="investigation_not_found",
        )
    return investigation


def get_event(session: Session, event_id: str) -> Event | None:
    return session.get(Event, event_id)


def require_event(session: Session, event_id: str) -> Event:
    event = get_event(session, event_id)
    if event is None:
        raise NotFoundError(f"Event '{event_id}' was not found.", code="event_not_found")
    return event


def _ensure_writable(investigation: Investigation) -> None:
    if investigation.archived_at is not None:
        raise ConflictError(
            "Archived investigations are read-only. Restore the investigation before "
            "changing its events.",
            code="investigation_archived",
        )


def create_event(
    session: Session, investigation: Investigation, payload: EventCreate
) -> Event:
    _ensure_writable(investigation)
    event = Event(
        investigation_id=investigation.id,
        title=payload.title,
        description=payload.description,
        category=payload.category,
        event_type=payload.event_type,
        occurred_at=payload.occurred_at,
        severity=payload.severity,
        confidence=payload.confidence,
        source_type=payload.source_type,
        source_name=payload.source_name,
        source_reference=payload.source_reference,
        location=payload.location,
        event_metadata=payload.metadata,
        tag_links=[EventTag(tag=tag) for tag in payload.tags],
    )
    session.add(event)
    session.commit()
    session.refresh(event)
    logger.info(
        "event created id=%s investigation=%s category=%s severity=%s",
        event.id,
        event.investigation_id,
        event.category.value,
        event.severity.value,
    )
    return event


def build_filtered_query(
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
) -> Select[tuple[Event]]:
    statement = select(Event).options(
        selectinload(Event.investigation), selectinload(Event.tag_links)
    )

    if investigation_id is not None:
        statement = statement.where(Event.investigation_id == investigation_id)
    if category is not None:
        statement = statement.where(Event.category == category)
    if severity is not None:
        statement = statement.where(Event.severity == severity)
    if confidence is not None:
        statement = statement.where(Event.confidence == confidence)
    if source_type is not None:
        statement = statement.where(Event.source_type == source_type)
    if event_type:
        statement = statement.where(
            func.lower(Event.event_type) == event_type.strip().lower()
        )
    if search:
        term = _escape_like(search.strip())
        if term:
            pattern = f"%{term}%"
            statement = statement.where(
                or_(
                    Event.title.ilike(pattern, escape="\\"),
                    Event.description.ilike(pattern, escape="\\"),
                )
            )
    if tags:
        wanted = sorted({tag.strip().lower() for tag in tags if tag.strip()})
        if wanted:
            statement = statement.where(
                Event.id.in_(
                    select(EventTag.event_id).where(EventTag.tag.in_(wanted))
                )
            )
    if occurred_from is not None:
        statement = statement.where(Event.occurred_at >= _as_utc(occurred_from))
    if occurred_to is not None:
        statement = statement.where(Event.occurred_at <= _as_utc(occurred_to))

    if occurred_from and occurred_to and _as_utc(occurred_from) > _as_utc(occurred_to):
        raise BadRequestError(
            "The start of the date range must not be after its end.",
            code="invalid_date_range",
        )
    return statement


def list_events(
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
    sort: str = "occurred_at",
    order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Event], int]:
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

    total = session.scalar(select(func.count()).select_from(statement.subquery())) or 0

    column = SORT_EXPRESSIONS.get(sort, Event.occurred_at)
    ordered = column.asc() if order == "asc" else column.desc()
    statement = statement.order_by(
        ordered, Event.created_at.desc(), Event.id.asc()
    ).offset((page - 1) * page_size).limit(page_size)

    items = list(session.scalars(statement).unique().all())
    return items, total


def update_event(session: Session, event: Event, payload: EventUpdate) -> Event:
    _ensure_writable(event.investigation)

    changes = payload.model_dump(exclude_unset=True)
    if "metadata" in changes:
        event.event_metadata = changes.pop("metadata")
    if "tags" in changes:
        wanted = changes.pop("tags")
        event.tag_links = [EventTag(tag=tag) for tag in wanted]
    for field, value in changes.items():
        setattr(event, field, value)

    event.updated_at = utc_now()
    session.commit()
    session.refresh(event)
    logger.info("event updated id=%s fields=%s", event.id, sorted(payload.model_fields_set))
    return event


def delete_event(session: Session, event: Event) -> None:
    _ensure_writable(event.investigation)
    event_id = event.id
    session.delete(event)
    session.commit()
    logger.info("event deleted id=%s", event_id)


def event_stats(
    session: Session, *, investigation_id: str | None = None
) -> EventStatsResponse:
    if investigation_id is not None:
        require_investigation(session, investigation_id)

    def scoped(statement):  # type: ignore[no-untyped-def]
        if investigation_id is not None:
            return statement.where(Event.investigation_id == investigation_id)
        return statement

    total = session.scalar(scoped(select(func.count()).select_from(Event))) or 0
    recent_cutoff = utc_now() - RECENT_WINDOW
    recent = (
        session.scalar(
            scoped(
                select(func.count())
                .select_from(Event)
                .where(Event.created_at >= recent_cutoff)
            )
        )
        or 0
    )

    severity_rows = session.execute(
        scoped(select(Event.severity, func.count()).select_from(Event)).group_by(
            Event.severity
        )
    ).all()
    category_rows = session.execute(
        scoped(select(Event.category, func.count()).select_from(Event)).group_by(
            Event.category
        )
    ).all()

    severity_counts = {severity.value: 0 for severity in EventSeverity}
    for severity, count in severity_rows:
        key = severity.value if isinstance(severity, EventSeverity) else str(severity)
        severity_counts[key] = severity_counts.get(key, 0) + int(count)

    category_counts = {category.value: 0 for category in EventCategory}
    for category, count in category_rows:
        key = category.value if isinstance(category, EventCategory) else str(category)
        category_counts[key] = category_counts.get(key, 0) + int(count)

    tag_rows = session.execute(
        scoped(
            select(EventTag.tag, func.count())
            .select_from(EventTag)
            .join(Event, Event.id == EventTag.event_id)
        )
        .group_by(EventTag.tag)
        .order_by(func.count().desc(), EventTag.tag.asc())
        .limit(8)
    ).all()

    return EventStatsResponse(
        total=int(total),
        recent_7_days=int(recent),
        high=severity_counts.get(EventSeverity.HIGH.value, 0),
        critical=severity_counts.get(EventSeverity.CRITICAL.value, 0),
        by_severity=severity_counts,
        by_category=category_counts,
        top_tags=[TagCount(tag=tag, count=int(count)) for tag, count in tag_rows],
    )
