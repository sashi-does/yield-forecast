from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_field_ops
from app.db.session import get_db
from app.models import User
from app.core.errors import ForbiddenError
from app.models.enums import InvestigationStatus, UserRole
from app.schemas.common import Page
from app.schemas.workflow import (
    EntryCreate,
    EscalateRequest,
    InvestigationCreate,
    InvestigationDetail,
    InvestigationListItem,
    InvestigationUpdate,
    SubmitReviewRequest,
)
from app.services import investigation_service as svc

router = APIRouter(prefix="/investigations", tags=["investigations"])


@router.get("", response_model=Page[InvestigationListItem])
def list_investigations(
    field: Optional[str] = Query(None, max_length=32),
    status: Optional[InvestigationStatus] = None,
    active_only: bool = False,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return svc.list_investigations(db, page, page_size, field, status, active_only)


@router.post("", response_model=InvestigationDetail, status_code=201)
def create_investigation(data: InvestigationCreate, user: User = Depends(require_field_ops), db: Session = Depends(get_db)):
    return svc.create(db, data, user)


@router.get("/{investigation_id}", response_model=InvestigationDetail)
def get_investigation(investigation_id: int, _: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return svc.detail(db, investigation_id)


@router.patch("/{investigation_id}", response_model=InvestigationDetail)
def update_investigation(
    investigation_id: int, data: InvestigationUpdate, user: User = Depends(require_field_ops), db: Session = Depends(get_db)
):
    return svc.update(db, investigation_id, data, user)


@router.post("/{investigation_id}/entries", response_model=InvestigationDetail, status_code=201)
def add_entry(
    investigation_id: int, data: EntryCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    if data.kind == "action" and user.role == UserRole.AGRONOMIST:
        raise ForbiddenError("Recording field actions is done by Field Managers; add a note or observation instead")
    return svc.add_entry(db, investigation_id, data, user)


@router.post("/{investigation_id}/escalate", response_model=InvestigationDetail)
def escalate(
    investigation_id: int, data: EscalateRequest, user: User = Depends(require_field_ops), db: Session = Depends(get_db)
):
    return svc.escalate(db, investigation_id, data.reason, user)


@router.post("/{investigation_id}/submit-review", response_model=InvestigationDetail)
def submit_for_review(
    investigation_id: int,
    data: SubmitReviewRequest,
    user: User = Depends(require_field_ops),
    db: Session = Depends(get_db),
):
    return svc.submit_for_review(db, investigation_id, data.notes, user)
