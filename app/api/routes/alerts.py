from datetime import datetime
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_field_ops
from app.db.session import get_db
from app.models import User
from app.models.enums import AlertStatus, AlertType, Priority
from app.schemas.common import Page, SortDir
from app.schemas.workflow import AlertOut, AlertStatusUpdate, AlertSummary, InvestigationDetail
from app.services import alert_service, investigation_service

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=Page[AlertOut])
def list_alerts(
    priority: Optional[Priority] = None,
    alert_type: Optional[AlertType] = None,
    status: Optional[AlertStatus] = None,
    open_only: bool = False,
    field: Optional[str] = Query(None, max_length=32),
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    sort_by: Literal["priority", "created", "risk", "confidence"] = "priority",
    sort_dir: SortDir = "asc",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return alert_service.list_alerts(
        db, page, page_size, priority, alert_type, status, open_only, field, date_from, date_to, sort_by, sort_dir
    )


@router.get("/summary", response_model=AlertSummary)
def alert_summary(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return alert_service.summary(db)


@router.patch("/{alert_id}/status", response_model=AlertOut)
def update_alert_status(
    alert_id: int, data: AlertStatusUpdate, user: User = Depends(require_field_ops), db: Session = Depends(get_db)
):
    return alert_service.update_status(db, alert_id, data.status, user)


@router.post("/{alert_id}/investigation", response_model=InvestigationDetail, status_code=201)
def start_investigation(alert_id: int, user: User = Depends(require_field_ops), db: Session = Depends(get_db)):
    return investigation_service.start_from_alert(db, alert_id, user)


@router.post("/{alert_id}/send-for-review", response_model=InvestigationDetail)
def send_for_review(alert_id: int, user: User = Depends(require_field_ops), db: Session = Depends(get_db)):
    return investigation_service.send_alert_for_review(db, alert_id, user)
