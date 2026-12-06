"""ORM models.

Importing this package registers every table on ``Base.metadata`` so schema
creation always sees the full model set.
"""

from app.db.models.system import AppMetadata

__all__ = ["AppMetadata"]
