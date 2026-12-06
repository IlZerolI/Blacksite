"""Correlation endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import SessionDep
from app.schemas.correlation import CorrelationResponse
from app.services import correlation as service

router = APIRouter(prefix="/correlation", tags=["correlation"])


@router.get("", response_model=CorrelationResponse, summary="Correlate records for an investigation")
def correlate(
    session: SessionDep,
    investigation_id: Annotated[str | None, Query()] = None,
) -> CorrelationResponse:
    return service.correlate(session, investigation_id=investigation_id)
