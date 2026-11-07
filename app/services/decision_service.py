from datetime import datetime, timedelta
from typing import List, Optional

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.errors import NotFoundError, WorkflowError
from app.models import AgronomistReview, Decision, Field, RiskSnapshot, User
from app.models.enums import DecisionStatus, DecisionType, FieldStatus, RiskLevel
from app.schemas.common import Page
from app.schemas.risk import TimelineEvent
from app.schemas.workflow import DecisionDetail, DecisionListItem
from app.services import investigation_service
from app.services import presenters as P
from app.services.field_service import previous_snapshots

SORT_COLUMNS = {
    "decided": Decision.decided_at,
    "action": Decision.action_type,
    "risk": RiskSnapshot.overall_risk_score,
    "field": Field.field_code,
}


def _query():
    return (
        select(Decision)
        .join(Field, Decision.field_id == Field.id)
        .outerjoin(RiskSnapshot, Decision.snapshot_id == RiskSnapshot.id)
        .options(
            joinedload(Decision.field).joinedload(Field.latest_snapshot),
            joinedload(Decision.snapshot),
            joinedload(Decision.decided_by),
            joinedload(Decision.review).joinedload(AgronomistReview.submitted_by),
            joinedload(Decision.review).joinedload(AgronomistReview.reviewer),
        )
    )


def list_decisions(
    db: Session,
    page: int,
    page_size: int,
    search: Optional[str] = None,
    field: Optional[str] = None,
    decision_type: Optional[DecisionType] = None,
    risk_level: Optional[RiskLevel] = None,
    status: Optional[DecisionStatus] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    sort_by: str = "decided",
    sort_dir: str = "desc",
    source: Optional[str] = None,
    trigger_source: Optional[str] = None,
    season: Optional[int] = None,
) -> Page[DecisionListItem]:
    stmt = _query()
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Field.field_code.ilike(like),
                Decision.reason.ilike(like),
                Decision.final_recommendation.ilike(like),
                Decision.action_type.ilike(like),
                Decision.treatment_outcome.ilike(like),
                Field.crop_type.ilike(like),
            )
        )
    if source:
        stmt = stmt.where(Decision.source == source)
    if trigger_source:
        stmt = stmt.where(Decision.trigger_source == trigger_source)
    if season:
        stmt = stmt.where(func.extract("year", Decision.decided_at) == season)
    if field:
        stmt = stmt.where(Field.field_code == field)
    if decision_type:
        stmt = stmt.where(Decision.decision_type == decision_type)
    if risk_level:
        stmt = stmt.where(RiskSnapshot.risk_level == risk_level)
    if status:
        stmt = stmt.where(Decision.status == status)
    if date_from:
        stmt = stmt.where(Decision.decided_at >= date_from)
    if date_to:
        stmt = stmt.where(Decision.decided_at <= date_to)
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    col = SORT_COLUMNS.get(sort_by, Decision.decided_at)
    stmt = stmt.order_by(col.desc() if sort_dir == "desc" else col.asc(), Decision.id.desc())
    stmt = stmt.offset((page - 1) * page_size).limit(page_size)
    return Page.build([P.decision_item(d) for d in db.scalars(stmt).unique()], total, page, page_size)


def filter_options(db: Session) -> dict:
    triggers = [t for t in db.scalars(select(Decision.trigger_source).distinct().order_by(Decision.trigger_source)) if t]
    years = sorted(
        {int(y) for y in db.scalars(select(func.extract("year", Decision.decided_at)).distinct()) if y},
        reverse=True,
    )
    return {"trigger_sources": triggers, "seasons": years}


def get_decision(db: Session, decision_id: int) -> Decision:
    d = db.scalar(_query().where(Decision.id == decision_id))
    if d is None:
        raise NotFoundError(f"Decision #{decision_id} not found")
    return d


def _timeline(d: Decision) -> List[TimelineEvent]:
    events: List[TimelineEvent] = []
    inv = d.investigation
    if inv is not None:
        events.append(
            TimelineEvent(
                id=f"inv-{inv.id}",
                type="investigation",
                title=f"Investigation #{inv.id} opened",
                description=inv.reason,
                timestamp=inv.created_at,
                actor=inv.created_by.full_name if inv.created_by else None,
                ref_id=inv.id,
            )
        )
    r = d.review
    if r is not None:
        events.append(
            TimelineEvent(
                id=f"review-{r.id}",
                type="review",
                title="Submitted for agronomist review",
                description=r.submission_notes,
                timestamp=r.submitted_at,
                actor=r.submitted_by.full_name if r.submitted_by else None,
                ref_id=r.id,
            )
        )
        if r.started_at and r.started_at < d.decided_at:
            events.append(
                TimelineEvent(
                    id=f"review-start-{r.id}",
                    type="review",
                    title="Review started",
                    timestamp=r.started_at,
                    actor=r.reviewer.full_name if r.reviewer else None,
                    ref_id=r.id,
                )
            )
    if d.source == "pipeline" and d.trigger_source:
        events.append(
            TimelineEvent(
                id=f"trigger-{d.id}",
                type="alert",
                title=f"{d.action_type or 'Intervention'} proposed ({d.trigger_source})",
                description=d.reason,
                timestamp=d.decided_at - timedelta(seconds=1),
                ref_id=d.id,
            )
        )
    events.append(
        TimelineEvent(
            id=f"decision-{d.id}",
            type="decision",
            title=f"Decision recorded: {d.decision_type.value.replace('_', ' ')}",
            description=d.treatment_outcome if d.source == "pipeline" and d.treatment_outcome else d.reason,
            timestamp=d.decided_at,
            actor=d.decided_by.full_name if d.decided_by else None,
            risk_level=d.snapshot.risk_level if d.snapshot else None,
            ref_id=d.id,
        )
    )
    events.sort(key=lambda e: e.timestamp)
    return events


def detail(db: Session, decision_id: int) -> DecisionDetail:
    d = get_decision(db, decision_id)
    s = d.snapshot
    previous = None
    if s is not None:
        previous = db.scalar(
            select(RiskSnapshot)
            .where(
                RiskSnapshot.field_id == d.field_id,
                RiskSnapshot.season_year == s.season_year,
                RiskSnapshot.week_index < s.week_index,
            )
            .order_by(RiskSnapshot.week_index.desc())
            .limit(1)
        )
    inv = investigation_service.get_investigation(db, d.investigation_id) if d.investigation_id else None
    prev_map = previous_snapshots(db, [d.field])
    return DecisionDetail(
        **P.decision_item(d).model_dump(),
        field=P.field_item(d.field, prev_map.get(d.field_id)),
        snapshot=P.snapshot_out(s, d.field.field_code) if s else None,
        signals=P.signal_readings(s, previous),
        original_recommendation=d.original_recommendation,
        comments=d.comments,
        review_notes=d.review.review_notes if d.review else None,
        review_id=d.review_id,
        investigation=P.investigation_detail(inv) if inv else None,
        timeline=_timeline(d),
    )


def set_status(db: Session, decision_id: int, status: DecisionStatus, user: User) -> DecisionDetail:
    d = get_decision(db, decision_id)
    if status != DecisionStatus.IMPLEMENTED:
        raise WorkflowError("Decisions can only be marked as implemented")
    if d.status != DecisionStatus.ACTIVE:
        raise WorkflowError("Only active decisions can be marked as implemented")
    if d.decision_type not in (DecisionType.APPROVED, DecisionType.MODIFIED):
        raise WorkflowError("Only approved or modified recommendations can be implemented")
    d.status = DecisionStatus.IMPLEMENTED
    if d.field.status == FieldStatus.ACTION_PLANNED:
        d.field.status = FieldStatus.MONITORING
    db.commit()
    return detail(db, decision_id)
