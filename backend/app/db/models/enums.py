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


class EventCategory(StrEnum):
    GENERAL = "general"
    DIGITAL = "digital"
    NETWORK = "network"
    SYSTEM = "system"
    COMMUNICATION = "communication"
    FINANCIAL = "financial"
    LOCATION = "location"
    DOCUMENT = "document"
    OTHER = "other"


class EventSeverity(StrEnum):
    INFORMATIONAL = "informational"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class EventConfidence(StrEnum):
    """How well supported an event is, independent of its severity."""

    UNVERIFIED = "unverified"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CONFIRMED = "confirmed"


class EventSourceType(StrEnum):
    MANUAL = "manual"
    IMPORTED = "imported"
    OTHER = "other"


SEVERITY_RANK: dict[EventSeverity, int] = {
    EventSeverity.INFORMATIONAL: 1,
    EventSeverity.LOW: 2,
    EventSeverity.MEDIUM: 3,
    EventSeverity.HIGH: 4,
    EventSeverity.CRITICAL: 5,
}

EVENT_SORTABLE_FIELDS = ("occurred_at", "created_at", "updated_at", "severity")

#: Severities that warrant attention in workspace summaries.
ELEVATED_SEVERITIES = (EventSeverity.HIGH, EventSeverity.CRITICAL)


class EvidenceType(StrEnum):
    DOCUMENT = "document"
    IMAGE = "image"
    TEXT = "text"
    LOG = "log"
    NETWORK = "network"
    ARCHIVE = "archive"
    OTHER = "other"


class EvidenceStatus(StrEnum):
    """Analyst review state, independent of file integrity."""

    COLLECTED = "collected"
    REVIEWED = "reviewed"
    DISPUTED = "disputed"
    EXCLUDED = "excluded"


class IntegrityStatus(StrEnum):
    """Result of comparing stored bytes with the hash recorded at import."""

    UNVERIFIED = "unverified"
    VERIFIED = "verified"
    MODIFIED = "modified"
    MISSING = "missing"


EVIDENCE_SORTABLE_FIELDS = ("imported_at", "created_at", "title", "file_size")

#: Evidence types the API can preview inline. Everything else is download-only.
PREVIEWABLE_TEXT_TYPES = (EvidenceType.TEXT, EvidenceType.LOG)


class LogSeverity(StrEnum):
    TRACE = "trace"
    DEBUG = "debug"
    INFO = "info"
    NOTICE = "notice"
    WARNING = "warning"
    ERROR = "error"
    CRITICAL = "critical"
    ALERT = "alert"
    EMERGENCY = "emergency"
    UNKNOWN = "unknown"


LOG_SEVERITY_RANK: dict[LogSeverity, int] = {
    LogSeverity.TRACE: 1,
    LogSeverity.DEBUG: 2,
    LogSeverity.INFO: 3,
    LogSeverity.NOTICE: 4,
    LogSeverity.WARNING: 5,
    LogSeverity.ERROR: 6,
    LogSeverity.CRITICAL: 7,
    LogSeverity.ALERT: 8,
    LogSeverity.EMERGENCY: 9,
    LogSeverity.UNKNOWN: 0,
}


LOG_SORTABLE_FIELDS = ("timestamp", "created_at", "severity", "source", "host")
