"""Investigation operations.

The service owns query construction, validation of state transitions and
transaction boundaries so the route layer stays thin.
"""

from __future__ import annotations

from sqlalchemy import Select, case, func, or_, select
from sqlalchemy.orm import Session

from app.core.errors import ConflictError
from app.core.logging import get_logger
from app.db.base import utc_now
from app.db.models.enums import (
    ALLOWED_STATUS_TRANSITIONS,
    InvestigationPriority,
    InvestigationStatus,
)
from app.db.models.investigation import Investigation
from app.schemas.investigation import (
    InvestigationCreate,
    InvestigationStatsResponse,
    InvestigationUpdate,
)

logger = get_logger(__name__)

PRIORITY_EXPRESSION = case(
    (Investigation.priority == InvestigationPriority.CRITICAL, 4),
    (Investigation.priority == InvestigationPriority.HIGH, 3),
    (Investigation.priority == InvestigationPriority.MEDIUM, 2),
    else_=1,
)

SORT_EXPRESSIONS = {
    "created_at": Investigation.created_at,
    "updated_at": Investigation.updated_at,
    "priority": PRIORITY_EXPRESSION,
    "title": func.lower(Investigation.title),
}


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def create_investigation(session: Session, payload: InvestigationCreate) -> Investigation:
    investigation = Investigation(
        title=payload.title,
        description=payload.description,
        status=payload.status,
        priority=payload.priority,
    )
    session.add(investigation)
    session.commit()
    session.refresh(investigation)
    logger.info(
        "investigation created id=%s status=%s priority=%s",
        investigation.id,
        investigation.status.value,
        investigation.priority.value,
    )
    return investigation


def get_investigation(session: Session, investigation_id: str) -> Investigation | None:
    return session.get(Investigation, investigation_id)


def build_filtered_query(
    *,
    search: str | None,
    status: InvestigationStatus | None,
    priority: InvestigationPriority | None,
    include_archived: bool,
) -> Select[tuple[Investigation]]:
    statement = select(Investigation)
    if not include_archived:
        statement = statement.where(Investigation.archived_at.is_(None))
    if status is not None:
        statement = statement.where(Investigation.status == status)
    if priority is not None:
        statement = statement.where(Investigation.priority == priority)
    if search:
        term = _escape_like(search.strip())
        if term:
            pattern = f"%{term}%"
            statement = statement.where(
                or_(
                    Investigation.title.ilike(pattern, escape="\\"),
                    Investigation.description.ilike(pattern, escape="\\"),
                )
            )
    return statement


def list_investigations(
    session: Session,
    *,
    search: str | None = None,
    status: InvestigationStatus | None = None,
    priority: InvestigationPriority | None = None,
    include_archived: bool = False,
    sort: str = "updated_at",
    order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Investigation], int]:
    statement = build_filtered_query(
        search=search,
        status=status,
        priority=priority,
        include_archived=include_archived,
    )

    total = session.scalar(select(func.count()).select_from(statement.subquery())) or 0

    column = SORT_EXPRESSIONS.get(sort, Investigation.updated_at)
    ordered = column.asc() if order == "asc" else column.desc()
    statement = statement.order_by(
        ordered, Investigation.created_at.desc(), Investigation.id.asc()
    )
    statement = statement.offset((page - 1) * page_size).limit(page_size)

    items = list(session.scalars(statement).all())
    return items, total


def update_investigation(
    session: Session, investigation: Investigation, payload: InvestigationUpdate
) -> Investigation:
    if investigation.archived_at is not None:
        raise ConflictError(
            "Archived investigations are read-only. Restore the investigation before editing it.",
            code="investigation_archived",
        )

    changes = payload.model_dump(exclude_unset=True)
    target_status = changes.get("status")

    if (
        isinstance(target_status, InvestigationStatus)
        and target_status != investigation.status
        and target_status not in ALLOWED_STATUS_TRANSITIONS[investigation.status]
    ):
        allowed = sorted(
            state.value for state in ALLOWED_STATUS_TRANSITIONS[investigation.status]
        )
        raise ConflictError(
            f"Cannot move an investigation from '{investigation.status.value}' to "
            f"'{target_status.value}'.",
            code="invalid_status_transition",
            details={
                "from": investigation.status.value,
                "to": target_status.value,
                "allowed": allowed,
            },
        )

    for field, value in changes.items():
        setattr(investigation, field, value)

    session.commit()
    session.refresh(investigation)
    logger.info("investigation updated id=%s fields=%s", investigation.id, sorted(changes))
    return investigation


def archive_investigation(
    session: Session, investigation: Investigation
) -> Investigation:
    if investigation.archived_at is None:
        investigation.archived_at = utc_now()
        session.commit()
        session.refresh(investigation)
        logger.info("investigation archived id=%s", investigation.id)
    return investigation


def restore_investigation(
    session: Session, investigation: Investigation
) -> Investigation:
    if investigation.archived_at is not None:
        investigation.archived_at = None
        session.commit()
        session.refresh(investigation)
        logger.info("investigation restored id=%s", investigation.id)
    return investigation


def delete_investigation(session: Session, investigation: Investigation) -> None:
    session.delete(investigation)
    session.commit()
    logger.info("investigation deleted id=%s", investigation.id)


def investigation_stats(session: Session) -> InvestigationStatsResponse:
    rows = session.execute(
        select(Investigation.status, func.count())
        .where(Investigation.archived_at.is_(None))
        .group_by(Investigation.status)
    ).all()

    counts = {status.value: 0 for status in InvestigationStatus}
    for status, count in rows:
        key = status.value if isinstance(status, InvestigationStatus) else str(status)
        counts[key] = counts.get(key, 0) + int(count)

    archived = (
        session.scalar(
            select(func.count())
            .select_from(Investigation)
            .where(Investigation.archived_at.is_not(None))
        )
        or 0
    )

    return InvestigationStatsResponse(
        total=sum(counts.values()),
        archived=int(archived),
        open=counts.get("open", 0),
        active=counts.get("active", 0),
        paused=counts.get("paused", 0),
        closed=counts.get("closed", 0),
    )


def latest_investigations(session: Session, limit: int = 5) -> list[Investigation]:
    statement = (
        select(Investigation)
        .where(Investigation.archived_at.is_(None))
        .order_by(Investigation.updated_at.desc(), Investigation.created_at.desc())
        .limit(limit)
    )
    return list(session.scalars(statement).all())
