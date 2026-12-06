"""Shared FastAPI dependencies."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core.config import Settings


def get_settings(request: Request) -> Settings:
    """Settings bound to the running application instance."""
    return request.app.state.settings


def get_db_session(request: Request) -> Iterator[Session]:
    """Yield a request-scoped database session."""
    session = Session(request.app.state.engine, expire_on_commit=False)
    try:
        yield session
    finally:
        session.close()


SettingsDep = Annotated[Settings, Depends(get_settings)]
SessionDep = Annotated[Session, Depends(get_db_session)]

__all__ = ["get_settings", "get_db_session", "SettingsDep", "SessionDep"]
