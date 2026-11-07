from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.errors import ConflictError, NotFoundError, WorkflowError
from app.db.base import utcnow
from app.models import AgronomistReview, Alert, Investigation, InvestigationEntry, User
from app.models.enums import (
    AlertStatus,
    AlertType,
    EntryKind,
    FieldStatus,
    InvestigationStatus,
    Priority,
    ReviewStatus,
)
from app.models.field import Field
from app.schemas.common import Page
from app.schemas.workflow import (
    EntryCreate,
    InvestigationCreate,
    InvestigationDetail,
    InvestigationListItem,
    InvestigationUpdate,
)
from app.services import alert_service
from app.services import presenters as P
from app.services.field_service import active_investigation, get_field


def _query():
    return select(Investigation).options(
        joinedload(Investigation.field),
        joinedload(Investigation.snapshot),
        joinedload(Investigation.created_by),
        selectinload(Investigation.entries).joinedload(InvestigationEntry.author),
        selectinload(Investigation.reviews).joinedload(AgronomistReview.decision),
    )


def get_investigation(db: Session, investigation_id: int) -> Investigation:
    inv = db.scalar(_query().where(Investigation.id == investigation_id))
    if inv is None:
        raise NotFoundError(f"Investigation #{investigation_id} not found")
    return inv


def detail(db: Session, investigation_id: int) -> InvestigationDetail:
    return P.investigation_detail(get_investigation(db, investigation_id))


def list_investigations(
    db: Session,
    page: int,
    page_size: int,
    field: Optional[str] = None,
    status: Optional[InvestigationStatus] = None,
    active_only: bool = False,
) -> Page[InvestigationListItem]:
    stmt = _query().join(Field, Investigation.field_id == Field.id)
    if field:
        stmt = stmt.where(Field.field_code.ilike(f"%{field.strip()}%"))
    if status:
        stmt = stmt.where(Investigation.status == status)
    elif active_only:
        stmt = stmt.where(Investigation.status != InvestigationStatus.CLOSED)
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    stmt = stmt.order_by(Investigation.updated_at.desc()).offset((page - 1) * page_size).limit(page_size)
    return Page.build([P.investigation_item(i) for i in db.scalars(stmt).unique()], total, page, page_size)


def _entry(inv: Investigation, user: Optional[User], kind: EntryKind, content: str) -> None:
    inv.entries.append(InvestigationEntry(author=user, kind=kind, content=content, created_at=utcnow()))
    inv.updated_at = utcnow()


def create(db: Session, data: InvestigationCreate, user: User) -> InvestigationDetail:
    field = get_field(db, data.field_code)
    alert: Optional[Alert] = None
    if data.alert_id is not None:
        alert = alert_service.get_alert(db, data.alert_id)
        if alert.field_id != field.id:
            raise WorkflowError("Alert does not belong to this field")

    existing = active_investigation(db, field.id)
    if existing is not None:
        raise ConflictError(
            f"Field {field.field_code} already has an active investigation (#{existing.id})",
            code=f"active_investigation:{existing.id}",
        )

    inv = Investigation(
        field=field,
        alert=alert,
        snapshot=field.latest_snapshot,
        created_by=user,
        reason=data.reason,
        findings=data.findings or None,
        recommended_action=data.recommended_action or None,
        notes=data.notes or None,
        priority=data.priority,
    )
    db.add(inv)
    _entry(inv, user, EntryKind.STATUS_CHANGE, "Investigation opened")
    if data.observation:
        _entry(inv, user, EntryKind.OBSERVATION, data.observation)
    field.status = FieldStatus.UNDER_INVESTIGATION
    db.flush()
    if alert is not None:
        alert.investigation_id = inv.id
        alert_service.acknowledge(alert, user)
    db.commit()
    return detail(db, inv.id)


def start_from_alert(db: Session, alert_id: int, user: User) -> InvestigationDetail:
    """Open an investigation for an alert, or link the alert to the field's active one."""
    alert = alert_service.get_alert(db, alert_id)
    existing = active_investigation(db, alert.field_id)
    if existing is not None:
        alert.investigation_id = existing.id
        alert_service.acknowledge(alert, user)
        db.commit()
        return detail(db, existing.id)
    priority = alert.priority if alert.priority != Priority.LOW else Priority.MEDIUM
    return create(
        db,
        InvestigationCreate(
            field_code=alert.field.field_code,
            alert_id=alert.id,
            reason=alert.reason,
            priority=priority,
        ),
        user,
    )


def _require_open(inv: Investigation) -> None:
    if inv.status == InvestigationStatus.CLOSED:
        raise WorkflowError("Investigation is closed")


def update(db: Session, investigation_id: int, data: InvestigationUpdate, user: User) -> InvestigationDetail:
    inv = get_investigation(db, investigation_id)
    _require_open(inv)
    changes = data.model_dump(exclude_unset=True)
    for key, value in changes.items():
        setattr(inv, key, value.strip() if isinstance(value, str) else value)
    if changes:
        _entry(inv, user, EntryKind.STATUS_CHANGE, "Updated " + ", ".join(k.replace("_", " ") for k in changes))
    db.commit()
    return detail(db, inv.id)


def add_entry(db: Session, investigation_id: int, data: EntryCreate, user: User) -> InvestigationDetail:
    inv = get_investigation(db, investigation_id)
    _require_open(inv)
    _entry(inv, user, EntryKind(data.kind), data.content.strip())
    db.commit()
    return detail(db, inv.id)


def escalate(db: Session, investigation_id: int, reason: str, user: User) -> InvestigationDetail:
    inv = get_investigation(db, investigation_id)
    _require_open(inv)
    if inv.status == InvestigationStatus.SENT_FOR_REVIEW:
        raise WorkflowError("Investigation is already awaiting agronomist review")
    inv.status = InvestigationStatus.ESCALATED
    inv.priority = Priority.CRITICAL if inv.priority in (Priority.CRITICAL, Priority.HIGH) else Priority.HIGH
    _entry(inv, user, EntryKind.ESCALATION, reason.strip())

    snap = inv.field.latest_snapshot
    already = db.scalar(
        select(Alert).where(
            Alert.field_id == inv.field_id,
            Alert.alert_type == AlertType.REVIEW_REQUIRED,
            Alert.status != AlertStatus.RESOLVED,
        )
    )
    if already is None:
        db.add(
            Alert(
                field_id=inv.field_id,
                snapshot=snap,
                alert_type=AlertType.REVIEW_REQUIRED,
                priority=inv.priority,
                status=AlertStatus.ACKNOWLEDGED,
                reason=f"Escalated from investigation #{inv.id}: {reason.strip()[:200]}",
                risk_score=snap.overall_risk_score if snap else None,
                confidence_score=snap.confidence_score if snap else None,
                investigation_id=inv.id,
                acknowledged_by=user,
                acknowledged_at=utcnow(),
            )
        )
    db.commit()
    return detail(db, inv.id)


def submit_for_review(db: Session, investigation_id: int, notes: Optional[str], user: User) -> InvestigationDetail:
    inv = get_investigation(db, investigation_id)
    _require_open(inv)
    if inv.status == InvestigationStatus.SENT_FOR_REVIEW:
        raise WorkflowError("Investigation is already awaiting agronomist review")
    if not (inv.recommended_action or "").strip():
        raise WorkflowError("Add a recommended action before sending for review")

    open_review = db.scalar(
        select(AgronomistReview).where(
            AgronomistReview.investigation_id == inv.id, AgronomistReview.status != ReviewStatus.COMPLETED
        )
    )
    if open_review is not None:
        raise ConflictError("A review for this investigation is already open")

    inv.status = InvestigationStatus.SENT_FOR_REVIEW
    inv.field.status = FieldStatus.IN_REVIEW
    db.add(
        AgronomistReview(
            investigation=inv,
            field_id=inv.field_id,
            snapshot=inv.field.latest_snapshot,
            submitted_by=user,
            submission_notes=(notes or "").strip() or None,
            submitted_at=utcnow(),
        )
    )
    _entry(inv, user, EntryKind.STATUS_CHANGE, "Sent to agronomist review")

    for alert in db.scalars(
        select(Alert).where(Alert.field_id == inv.field_id, Alert.status.in_([AlertStatus.NEW, AlertStatus.ACKNOWLEDGED]))
    ):
        if alert.investigation_id in (None, inv.id):
            alert.investigation_id = inv.id
            alert.status = AlertStatus.IN_REVIEW
    db.commit()
    return detail(db, inv.id)


def send_alert_for_review(db: Session, alert_id: int, user: User) -> InvestigationDetail:
    inv_detail = start_from_alert(db, alert_id, user)
    inv = get_investigation(db, inv_detail.id)
    if inv.status == InvestigationStatus.SENT_FOR_REVIEW:
        return inv_detail
    if not (inv.recommended_action or "").strip():
        guidance = P.recommended_action(inv.field.latest_snapshot)
        inv.recommended_action = guidance or "Agronomist to assess alert and recommend action"
    return submit_for_review(db, inv.id, f"Sent from alert #{alert_id}", user)
