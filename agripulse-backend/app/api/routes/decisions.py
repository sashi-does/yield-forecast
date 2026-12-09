from datetime import datetime
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_field_ops
from app.db.session import get_db
from app.models import User
from app.models.enums import DecisionStatus, DecisionType, RiskLevel
from app.schemas.common import Page, SortDir
from app.schemas.workflow import DecisionDetail, DecisionFilterOptions, DecisionListItem, DecisionStatusUpdate
from app.services import decision_service

router = APIRouter(prefix="/decisions", tags=["decisions"])


@router.get("", response_model=Page[DecisionListItem])
def list_decisions(
    search: Optional[str] = Query(None, max_length=100),
    field: Optional[str] = Query(None, max_length=32),
    decision_type: Optional[DecisionType] = None,
    risk_level: Optional[RiskLevel] = None,
    status: Optional[DecisionStatus] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    source: Optional[Literal["app", "pipeline"]] = None,
    trigger_source: Optional[str] = Query(None, max_length=64),
    season: Optional[int] = Query(None, ge=1990, le=2100),
    sort_by: Literal["decided", "risk", "field", "action"] = "decided",
    sort_dir: SortDir = "desc",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return decision_service.list_decisions(
        db,
        page,
        page_size,
        search,
        field,
        decision_type,
        risk_level,
        status,
        date_from,
        date_to,
        sort_by,
        sort_dir,
        source=source,
        trigger_source=trigger_source,
        season=season,
    )


@router.get("/filters", response_model=DecisionFilterOptions)
def filter_options(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return decision_service.filter_options(db)


@router.get("/{decision_id}", response_model=DecisionDetail)
def get_decision(decision_id: int, _: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return decision_service.detail(db, decision_id)


@router.patch("/{decision_id}/status", response_model=DecisionDetail)
def update_decision_status(
    decision_id: int, data: DecisionStatusUpdate, user: User = Depends(require_field_ops), db: Session = Depends(get_db)
):
    return decision_service.set_status(db, decision_id, DecisionStatus(data.status), user)
