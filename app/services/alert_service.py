from datetime import datetime
from typing import Optional

from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, joinedload

from app.core.errors import NotFoundError, WorkflowError
from app.db.base import utcnow
from app.models import Alert, Field, User
from app.models.enums import AlertStatus, AlertType, Priority
from app.schemas.common import Page
from app.schemas.workflow import AlertOut, AlertSummary
from app.services import presenters as P

PRIORITY_RANK = case(
    (Alert.priority == Priority.CRITICAL, 0),
    (Alert.priority == Priority.HIGH, 1),
    (Alert.priority == Priority.MEDIUM, 2),
    else_=3,
)
SORT_COLUMNS = {
    "created": Alert.created_at,
    "risk": Alert.risk_score,
    "confidence": Alert.confidence_score,
    "priority": PRIORITY_RANK,
}


def _query():
    return select(Alert).join(Field, Alert.field_id == Field.id).options(
        joinedload(Alert.field),
        joinedload(Alert.snapshot),
        joinedload(Alert.acknowledged_by),
        joinedload(Alert.resolved_by),
    )


def list_alerts(
    db: Session,
    page: int,
    page_size: int,
    priority: Optional[Priority] = None,
    alert_type: Optional[AlertType] = None,
    status: Optional[AlertStatus] = None,
    open_only: bool = False,
    field: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    sort_by: str = "priority",
    sort_dir: str = "asc",
) -> Page[AlertOut]:
    stmt = _query()
    if priority:
        stmt = stmt.where(Alert.priority == priority)
    if alert_type:
        stmt = stmt.where(Alert.alert_type == alert_type)
    if status:
        stmt = stmt.where(Alert.status == status)
    elif open_only:
        stmt = stmt.where(Alert.status != AlertStatus.RESOLVED)
    if field:
        stmt = stmt.where(Field.field_code.ilike(f"%{field.strip()}%"))
    if date_from:
        stmt = stmt.where(Alert.created_at >= date_from)
    if date_to:
        stmt = stmt.where(Alert.created_at <= date_to)

    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    col = SORT_COLUMNS.get(sort_by, PRIORITY_RANK)
    order = col.desc() if sort_dir == "desc" else col.asc()
    stmt = stmt.order_by(order, Alert.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
    items = [P.alert_out(a) for a in db.scalars(stmt).unique()]
    return Page.build(items, total, page, page_size)


def summary(db: Session) -> AlertSummary:
    by_status = dict(db.execute(select(Alert.status, func.count()).group_by(Alert.status)).all())
    open_by_priority = dict(
        db.execute(
            select(Alert.priority, func.count()).where(Alert.status != AlertStatus.RESOLVED).group_by(Alert.priority)
        ).all()
    )
    return AlertSummary(
        new=by_status.get(AlertStatus.NEW, 0),
        acknowledged=by_status.get(AlertStatus.ACKNOWLEDGED, 0),
        in_review=by_status.get(AlertStatus.IN_REVIEW, 0),
        resolved=by_status.get(AlertStatus.RESOLVED, 0),
        critical_open=open_by_priority.get(Priority.CRITICAL, 0),
        high_open=open_by_priority.get(Priority.HIGH, 0),
    )


def get_alert(db: Session, alert_id: int) -> Alert:
    alert = db.scalar(_query().where(Alert.id == alert_id))
    if alert is None:
        raise NotFoundError(f"Alert #{alert_id} not found")
    return alert


def acknowledge(alert: Alert, user: User) -> None:
    if alert.status == AlertStatus.NEW:
        alert.status = AlertStatus.ACKNOWLEDGED
        alert.acknowledged_by = user
        alert.acknowledged_at = utcnow()


def resolve(alert: Alert, user: User) -> None:
    alert.status = AlertStatus.RESOLVED
    alert.resolved_by = user
    alert.resolved_at = utcnow()


def update_status(db: Session, alert_id: int, status: str, user: User) -> AlertOut:
    alert = get_alert(db, alert_id)
    if alert.status == AlertStatus.RESOLVED:
        raise WorkflowError("Alert is already resolved")
    if status == AlertStatus.ACKNOWLEDGED.value:
        if alert.status != AlertStatus.NEW:
            raise WorkflowError("Only new alerts can be acknowledged")
        acknowledge(alert, user)
    elif status == AlertStatus.RESOLVED.value:
        resolve(alert, user)
    db.commit()
    return P.alert_out(get_alert(db, alert_id))
