"""ORM models.

Importing this package registers every table on ``Base.metadata`` so schema
migrations and diagnostics always see the full model set.
"""

from app.db.models.event import Event, EventTag
from app.db.models.evidence import Evidence, EvidenceTag
from app.db.models.investigation import Investigation
from app.db.models.log import LogImport, LogRecord
from app.db.models.network import NetworkDataset, NetworkRecord
from app.db.models.system import AppMetadata

__all__ = [
    "AppMetadata",
    "Event",
    "EventTag",
    "Evidence",
    "EvidenceTag",
    "Investigation",
    "LogImport",
    "LogRecord",
    "NetworkDataset",
    "NetworkRecord",
]
