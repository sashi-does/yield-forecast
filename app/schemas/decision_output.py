"""Decision Output schema — read-only view of the Decision Engine result.

Risk Intelligence fields (risk_score, risk_level, confidence, primary_driver,
missing_signals, conflicting_signals) are passed through unchanged from
RiskSnapshot.  The Decision Engine owns review_required, review_reasons,
priority, recommended_action, and action_reason.

Workflow state fields (field_status, review_status, last_decision_type,
decision_is_current) are read-only from existing workflow records —
no new DB tables are introduced.
"""

from typing import List, Optional

from app.models.enums import Priority, RiskLevel
from app.schemas.common import ApiModel
from app.schemas.risk import SignalKey


class DecisionOutput(ApiModel):
    field_code: str
    snapshot_id: int
    week_index: int

    # ── Risk Intelligence pass-through (owned by Team 2, never recomputed) ──
    risk_score: float
    risk_level: RiskLevel
    confidence: float
    primary_driver: Optional[SignalKey]
    missing_signals: List[SignalKey]
    # conflicting_signals is sourced directly from RiskSnapshot (synced from
    # the Risk Intelligence pipeline's CONFLICTING_SIGNALS_FLAG). When True,
    # the Decision Engine includes 'Conflicting signals' in review_reasons.
    conflicting_signals: Optional[bool] = None

    # ── Decision Engine outputs (owned by Team 1) ──
    review_required: bool
    review_reasons: List[str]
    priority: Priority
    recommended_action: Optional[str]
    action_reason: Optional[str]

    # ── Workflow state — read-only from existing records, no new tables ──
    field_status: Optional[str] = None
    review_status: Optional[str] = None          # pending / in_review / completed / null
    last_decision_type: Optional[str] = None     # approved / modified / rejected / further_investigation / null
    decision_is_current: bool = False            # True when latest decision was for this snapshot
