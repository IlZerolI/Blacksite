"""Report endpoints."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import SessionDep
from app.schemas.report import ReportResponse
from app.services import reports as service

router = APIRouter(prefix="/reports", tags=["reports"])


@router.get("", response_model=ReportResponse, summary="Generate an investigation report")
def generate_report(
    session: SessionDep,
    investigation_id: Annotated[str | None, Query()] = None,
) -> ReportResponse:
    data = service.build_report(session, investigation_id=investigation_id)
    return ReportResponse.model_validate(data)
