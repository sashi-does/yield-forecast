"""Decision Engine

Computes review_required, priority, review_reasons, recommended_action, and
action_reason from a field's latest RiskSnapshot.

Rules:
- Calls alert_rules.evaluate(snapshot, previous) read-only to obtain candidates.
- review_required = True when at least one candidate is returned.
- priority = highest priority among candidates using an explicit rank
  (critical=3, high=2, medium=1, low=0); falls back to 'low' when no candidates.
- review_reasons = the candidate reason strings; 'Conflicting signals' is
  appended only when the snapshot exposes conflicting_signals == True.
- Calls guidance.recommended_action_and_reason for the action + action_reason.

Risk Intelligence fields (risk_score, risk_level, confidence, primary_driver,
missing_signals) are passed through unchanged from RiskSnapshot.

No new thresholds, agricultural rules, or DB tables are introduced.
"""

from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.models import AgronomistReview, Decision, Field, RiskSnapshot
from app.models.enums import Priority
from app.schemas.decision_output import DecisionOutput
from app.services import alert_rules
from app.services.constants import CONFIDENCE_LOW
from app.services.guidance import recommended_action_and_reason
from app.services.presenters import missing_signals, primary_driver

# Explicit priority rank so string comparison is never used.
_PRIORITY_RANK: dict[Priority, int] = {
    Priority.CRITICAL: 3,
    Priority.HIGH: 2,
    Priority.MEDIUM: 1,
    Priority.LOW: 0,
}


def _previous_snapshot(db: Session, field: Field, latest: RiskSnapshot) -> Optional[RiskSnapshot]:
    """Return the snapshot immediately preceding `latest` in the same season.

    Finds the snapshot at the position before `latest` when all snapshots
    for the field/season are ordered by week_index.
    """
    snapshots = list(
        db.scalars(
            select(RiskSnapshot)
            .where(
                RiskSnapshot.field_id == field.id,
                RiskSnapshot.season_year == field.season_year,
            )
            .order_by(RiskSnapshot.week_index)
        )
    )
    if len(snapshots) >= 2:
        for i, s in enumerate(snapshots):
            if s.id == latest.id and i > 0:
                return snapshots[i - 1]
    return None


def _workflow_state(db: Session, field: Field, snapshot: RiskSnapshot) -> dict:
    """Read workflow state from existing records — no new tables, read-only.

    Returns:
    - field_status: the Field's current status value (str)
    - review_status: the latest AgronomistReview status for this field, or None
    - last_decision_type: the most recent Decision type for this field, or None
    - decision_is_current: True if the latest decision's snapshot_id == snapshot.id
    """
    latest_review = db.scalar(
        select(AgronomistReview)
        .where(AgronomistReview.field_id == field.id)
        .order_by(AgronomistReview.submitted_at.desc())
        .limit(1)
    )

    latest_decision = db.scalar(
        select(Decision)
        .where(Decision.field_id == field.id)
        .order_by(Decision.decided_at.desc())
        .limit(1)
    )

    review_status = latest_review.status.value if latest_review else None
    last_decision_type = latest_decision.decision_type.value if latest_decision else None
    decision_is_current = (
        latest_decision is not None and latest_decision.snapshot_id == snapshot.id
    )

    return dict(
        field_status=field.status.value,
        review_status=review_status,
        last_decision_type=last_decision_type,
        decision_is_current=decision_is_current,
    )


def build_decision_output(
    db: Session,
    field_code: str,
    snapshot_id: Optional[int] = None,
) -> DecisionOutput:
    """Build the Decision Output for *field_code*.

    If *snapshot_id* is given the engine uses that specific snapshot (it must
    belong to this field, otherwise ``NotFoundError`` is raised).  The previous
    snapshot is the one that immediately precedes it by week_index within the
    same season.

    When *snapshot_id* is omitted the engine defaults to the field's latest
    snapshot (original behaviour).

    Raises ``NotFoundError`` when the field, snapshot, or ownership check fail.
    """
    field = db.scalar(
        select(Field).where(Field.field_code == field_code)
    )
    if field is None:
        raise NotFoundError(f"Field {field_code} not found")

    if snapshot_id is not None:
        snapshot = db.scalar(
            select(RiskSnapshot).where(RiskSnapshot.id == snapshot_id)
        )
        if snapshot is None or snapshot.field_id != field.id:
            raise NotFoundError(
                f"Snapshot {snapshot_id} not found for field {field_code}"
            )
    else:
        snapshot = field.latest_snapshot
        if snapshot is None:
            raise NotFoundError(f"Field {field_code} has no pipeline data yet")

    previous = _previous_snapshot(db, field, snapshot)

    # ── Review-required + reasons ─────────────────────────────────────────────
    candidates = alert_rules.evaluate(snapshot, previous)
    review_required = len(candidates) > 0
    review_reasons = [c.reason for c in candidates]

    # ── Conflicting signals ───────────────────────────────────────────────────
    # Only append when explicitly True (False and None are both skipped).
    conflicting_flag: Optional[bool] = getattr(snapshot, "conflicting_signals", None)
    if conflicting_flag is True:
        review_reasons.append("Conflicting signals")

    # ── Priority (explicit rank, no string compare) ───────────────────────────
    if candidates:
        best_candidate = max(candidates, key=lambda c: _PRIORITY_RANK.get(c.priority, 0))
        priority = best_candidate.priority
    else:
        priority = Priority.LOW

    # ── Recommended action + reason ───────────────────────────────────────────
    driver = primary_driver(snapshot)
    level_value = snapshot.risk_level.value if snapshot.risk_level else None
    low_conf = snapshot.confidence_score < CONFIDENCE_LOW
    action, action_reason = recommended_action_and_reason(driver, level_value, low_conf)

    # ── Workflow state (read-only from existing records) ──────────────────────
    wf = _workflow_state(db, field, snapshot)

    return DecisionOutput(
        field_code=field.field_code,
        snapshot_id=snapshot.id,
        week_index=snapshot.week_index,
        # ── Risk Intelligence pass-through ────────────────────────────────────
        risk_score=snapshot.overall_risk_score,
        risk_level=snapshot.risk_level,
        confidence=snapshot.confidence_score,
        primary_driver=driver,
        missing_signals=missing_signals(snapshot),
        conflicting_signals=conflicting_flag,
        # ── Decision Engine outputs ───────────────────────────────────────────
        review_required=review_required,
        review_reasons=review_reasons,
        priority=priority,
        recommended_action=action,
        action_reason=action_reason,
        # ── Workflow state (read-only) ────────────────────────────────────────
        field_status=wf["field_status"],
        review_status=wf["review_status"],
        last_decision_type=wf["last_decision_type"],
        decision_is_current=wf["decision_is_current"],
    )
