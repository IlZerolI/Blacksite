"""Investigation domain vocabulary shared by the ORM models and API schemas."""

from __future__ import annotations

from enum import StrEnum


class InvestigationStatus(StrEnum):
    OPEN = "open"
    ACTIVE = "active"
    PAUSED = "paused"
    CLOSED = "closed"


class InvestigationPriority(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


PRIORITY_RANK: dict[InvestigationPriority, int] = {
    InvestigationPriority.LOW: 1,
    InvestigationPriority.MEDIUM: 2,
    InvestigationPriority.HIGH: 3,
    InvestigationPriority.CRITICAL: 4,
}

#: Status changes an investigation may make. Closed cases must be reopened to
#: ``open`` before they can become active again.
ALLOWED_STATUS_TRANSITIONS: dict[InvestigationStatus, frozenset[InvestigationStatus]] = {
    InvestigationStatus.OPEN: frozenset(
        {InvestigationStatus.OPEN, InvestigationStatus.ACTIVE, InvestigationStatus.PAUSED, InvestigationStatus.CLOSED}
    ),
    InvestigationStatus.ACTIVE: frozenset(
        {InvestigationStatus.OPEN, InvestigationStatus.ACTIVE, InvestigationStatus.PAUSED, InvestigationStatus.CLOSED}
    ),
    InvestigationStatus.PAUSED: frozenset(
        {InvestigationStatus.OPEN, InvestigationStatus.ACTIVE, InvestigationStatus.PAUSED, InvestigationStatus.CLOSED}
    ),
    InvestigationStatus.CLOSED: frozenset(
        {InvestigationStatus.CLOSED, InvestigationStatus.OPEN}
    ),
}

SORTABLE_FIELDS = ("created_at", "updated_at", "priority", "title")
