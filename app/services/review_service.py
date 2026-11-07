from typing import Optional

from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session, joinedload

from app.core.errors import NotFoundError, WorkflowError
from app.db.base import utcnow
from app.models import AgronomistReview, Alert, Decision, Field, InvestigationEntry, RiskSnapshot, User
from app.models.enums import (
    AlertStatus,
    DecisionStatus,
    DecisionType,
    EntryKind,
    FieldStatus,
    InvestigationStatus,
    ReviewStatus,
)
from app.schemas.common import Page
from app.schemas.suggestion import ReviewSuggestion
from app.schemas.workflow import ReviewCounts, ReviewDecisionRequest, ReviewDetail, ReviewListItem
from app.services import investigation_service, review_suggestion
from app.services import presenters as P
from app.services.field_service import previous_snapshots

ACTION_TO_DECISION = {
    "approve": DecisionType.APPROVED,
    "modify": DecisionType.MODIFIED,
    "reject": DecisionType.REJECTED,
    "request_investigation": DecisionType.FURTHER_INVESTIGATION,
}


def _query():
    return select(AgronomistReview).options(
        joinedload(AgronomistReview.field).joinedload(Field.latest_snapshot),
        joinedload(AgronomistReview.snapshot),
        joinedload(AgronomistReview.investigation),
        joinedload(AgronomistReview.submitted_by),
        joinedload(AgronomistReview.reviewer),
        joinedload(AgronomistReview.decision).joinedload(Decision.decided_by),
    )


def list_reviews(
    db: Session, page: int, page_size: int, status: Optional[ReviewStatus] = None, search: Optional[str] = None
) -> Page[ReviewListItem]:
    stmt = _query().join(Field, AgronomistReview.field_id == Field.id)
    if status:
        stmt = stmt.where(AgronomistReview.status == status)
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(or_(Field.field_code.ilike(like), Field.crop_type.ilike(like)))
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    order = (
        AgronomistReview.completed_at.desc()
        if status == ReviewStatus.COMPLETED
        else AgronomistReview.submitted_at.asc()
    )
    stmt = stmt.order_by(order).offset((page - 1) * page_size).limit(page_size)
    return Page.build([P.review_item(r) for r in db.scalars(stmt).unique()], total, page, page_size)


def counts(db: Session) -> ReviewCounts:
    rows = dict(db.execute(select(AgronomistReview.status, func.count()).group_by(AgronomistReview.status)).all())
    return ReviewCounts(
        pending=rows.get(ReviewStatus.PENDING, 0),
        in_review=rows.get(ReviewStatus.IN_REVIEW, 0),
        completed=rows.get(ReviewStatus.COMPLETED, 0),
    )


def get_review(db: Session, review_id: int) -> AgronomistReview:
    review = db.scalar(_query().where(AgronomistReview.id == review_id))
    if review is None:
        raise NotFoundError(f"Review #{review_id} not found")
    return review


def detail(db: Session, review_id: int) -> ReviewDetail:
    r = get_review(db, review_id)
    s = r.snapshot
    previous = None
    if s is not None:
        previous = db.scalar(
            select(RiskSnapshot).where(
                RiskSnapshot.field_id == r.field_id,
                RiskSnapshot.season_year == s.season_year,
                RiskSnapshot.week_index < s.week_index,
            ).order_by(RiskSnapshot.week_index.desc()).limit(1)
        )
    prior = db.scalars(
        select(Decision)
        .where(Decision.field_id == r.field_id, or_(Decision.review_id.is_(None), Decision.review_id != r.id))
        .options(joinedload(Decision.decided_by))
        .order_by(Decision.decided_at.desc())
        .limit(10)
    ).all()
    prev_map = previous_snapshots(db, [r.field])
    return ReviewDetail(
        **P.review_item(r).model_dump(),
        field=P.field_item(r.field, prev_map.get(r.field_id)),
        snapshot=P.snapshot_out(s, r.field.field_code) if s else None,
        signals=P.signal_readings(s, previous),
        investigation=investigation_service.detail(db, r.investigation_id),
        previous_decisions=[P.decision_brief(d) for d in prior],
        decision=P.decision_brief(r.decision) if r.decision else None,
        submission_notes=r.submission_notes,
        comments=r.comments,
        review_notes=r.review_notes,
        started_at=r.started_at,
    )


def start(db: Session, review_id: int, user: User) -> ReviewDetail:
    r = get_review(db, review_id)
    if r.status == ReviewStatus.COMPLETED:
        raise WorkflowError("Review is already completed")
    if r.status == ReviewStatus.PENDING:
        r.status = ReviewStatus.IN_REVIEW
        r.started_at = utcnow()
    r.reviewer = user
    db.commit()
    return detail(db, review_id)


def decide(db: Session, review_id: int, data: ReviewDecisionRequest, user: User) -> ReviewDetail:
    r = get_review(db, review_id)
    if r.status == ReviewStatus.COMPLETED:
        raise WorkflowError("Review is already completed")

    now = utcnow()
    inv = r.investigation
    field = r.field
    suggestion = review_suggestion.for_review(db, r)
    decision_type = ACTION_TO_DECISION[data.action]
    original = inv.recommended_action
    final = {
        DecisionType.APPROVED: original,
        DecisionType.MODIFIED: (data.final_recommendation or "").strip(),
        DecisionType.REJECTED: (data.final_recommendation or "").strip() or None,
        DecisionType.FURTHER_INVESTIGATION: None,
    }[decision_type]

    r.status = ReviewStatus.COMPLETED
    r.reviewer = user
    r.started_at = r.started_at or now
    r.completed_at = now
    r.comments = data.comments.strip()
    r.review_notes = (data.review_notes or "").strip() or None

    if decision_type in (DecisionType.APPROVED, DecisionType.MODIFIED):
        db.execute(
            update(Decision)
            .where(Decision.field_id == field.id, Decision.status == DecisionStatus.ACTIVE)
            .values(status=DecisionStatus.SUPERSEDED)
        )

    decision = Decision(
        field_id=field.id,
        review=r,
        investigation_id=inv.id,
        snapshot_id=r.snapshot_id,
        decision_type=decision_type,
        status=DecisionStatus.ACTIVE,
        original_recommendation=original,
        final_recommendation=final,
        reason=data.comments.strip(),
        comments=r.review_notes,
        decided_by=user,
        decided_at=now,
        suggested_action=suggestion.action,
        suggestion=suggestion.model_dump(mode="json"),
    )
    db.add(decision)

    label = decision_type.value.replace("_", " ")
    inv.entries.append(
        InvestigationEntry(
            author=user, kind=EntryKind.STATUS_CHANGE, content=f"Agronomist decision: {label}", created_at=now
        )
    )
    linked_alerts = db.scalars(
        select(Alert).where(
            Alert.field_id == field.id,
            Alert.status != AlertStatus.RESOLVED,
            or_(Alert.investigation_id == inv.id, Alert.status == AlertStatus.IN_REVIEW),
        )
    ).all()

    if decision_type == DecisionType.FURTHER_INVESTIGATION:
        inv.status = InvestigationStatus.OPEN
        field.status = FieldStatus.UNDER_INVESTIGATION
        for a in linked_alerts:
            a.status = AlertStatus.ACKNOWLEDGED
    else:
        inv.status = InvestigationStatus.CLOSED
        inv.closed_at = now
        if final:
            inv.recommended_action = final
        field.status = FieldStatus.MONITORING if decision_type == DecisionType.REJECTED else FieldStatus.ACTION_PLANNED
        for a in linked_alerts:
            a.status = AlertStatus.RESOLVED
            a.resolved_by = user
            a.resolved_at = now

    db.commit()
    return detail(db, review_id)


def suggestion(db: Session, review_id: int) -> ReviewSuggestion:
    """Suggested decision for a review; for a completed review, the one shown when it was decided."""
    r = get_review(db, review_id)
    if r.decision is not None and r.decision.suggestion:
        return ReviewSuggestion.model_validate(r.decision.suggestion)
    return review_suggestion.for_review(db, r)
