from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import Field, field_validator, model_validator

from app.models.enums import (
    AlertStatus,
    AlertType,
    DecisionStatus,
    DecisionType,
    EntryKind,
    InvestigationStatus,
    Priority,
    ReviewStatus,
    RiskLevel,
)
from app.schemas.common import ApiModel
from app.schemas.risk import FieldListItem, RiskSnapshotOut, SignalReading, TimelineEvent


def _required_text(v: Optional[str]) -> Optional[str]:
    return v.strip() if isinstance(v, str) else v


# ---------------------------- Alerts ----------------------------

class AlertOut(ApiModel):
    id: int
    field_id: int
    field_code: str
    crop_type: str
    alert_type: AlertType
    priority: Priority
    status: AlertStatus
    reason: str
    risk_score: Optional[float]
    confidence_score: Optional[float]
    risk_level: Optional[RiskLevel]
    investigation_id: Optional[int]
    acknowledged_by: Optional[str]
    resolved_by: Optional[str]
    created_at: datetime
    updated_at: datetime


class AlertStatusUpdate(ApiModel):
    status: Literal["acknowledged", "resolved"]
    note: Optional[str] = Field(None, max_length=1000)


class AlertSummary(ApiModel):
    new: int
    acknowledged: int
    in_review: int
    resolved: int
    critical_open: int
    high_open: int


# ------------------------- Investigations -------------------------

class EntryOut(ApiModel):
    id: int
    kind: EntryKind
    content: str
    author_name: Optional[str]
    created_at: datetime


class ReviewBrief(ApiModel):
    id: int
    status: ReviewStatus
    submitted_at: datetime
    completed_at: Optional[datetime]
    decision_type: Optional[DecisionType]


class InvestigationListItem(ApiModel):
    id: int
    field_code: str
    crop_type: str
    reason: str
    priority: Priority
    status: InvestigationStatus
    created_by: Optional[str]
    created_at: datetime
    updated_at: datetime
    entry_count: int
    risk_level: Optional[RiskLevel]
    risk_score: Optional[float]
    confidence_score: Optional[float]


class InvestigationDetail(InvestigationListItem):
    field_id: int
    alert_id: Optional[int]
    findings: Optional[str]
    recommended_action: Optional[str]
    notes: Optional[str]
    closed_at: Optional[datetime]
    entries: List[EntryOut]
    reviews: List[ReviewBrief]


class InvestigationCreate(ApiModel):
    field_code: str = Field(min_length=1, max_length=32)
    alert_id: Optional[int] = None
    reason: str = Field(min_length=3, max_length=500)
    observation: Optional[str] = Field(None, max_length=5000)
    findings: Optional[str] = Field(None, max_length=5000)
    recommended_action: Optional[str] = Field(None, max_length=5000)
    priority: Priority = Priority.MEDIUM
    notes: Optional[str] = Field(None, max_length=5000)

    _strip = field_validator("reason", "observation", "findings", "recommended_action", "notes")(_required_text)


class InvestigationUpdate(ApiModel):
    reason: Optional[str] = Field(None, min_length=3, max_length=500)
    findings: Optional[str] = Field(None, max_length=5000)
    recommended_action: Optional[str] = Field(None, max_length=5000)
    notes: Optional[str] = Field(None, max_length=5000)
    priority: Optional[Priority] = None


class EntryCreate(ApiModel):
    kind: Literal["observation", "note", "action"]
    content: str = Field(min_length=2, max_length=5000)


class EscalateRequest(ApiModel):
    reason: str = Field(min_length=3, max_length=2000)


class SubmitReviewRequest(ApiModel):
    notes: Optional[str] = Field(None, max_length=5000)


# ---------------------------- Reviews ----------------------------

class ReviewListItem(ApiModel):
    id: int
    field_id: int
    field_code: str
    crop_type: str
    status: ReviewStatus
    priority: Priority
    risk_level: Optional[RiskLevel]
    risk_score: Optional[float]
    confidence_score: Optional[float]
    primary_driver_label: Optional[str]
    investigation_id: int
    investigation_status: InvestigationStatus
    submitted_by: Optional[str]
    reviewer: Optional[str]
    submitted_at: datetime
    completed_at: Optional[datetime]


class DecisionBrief(ApiModel):
    id: int
    decision_type: DecisionType
    status: DecisionStatus
    final_recommendation: Optional[str]
    reason: str
    decided_by: Optional[str]
    decided_at: datetime
    suggested_action: Optional[str] = None


class ReviewDetail(ReviewListItem):
    field: FieldListItem
    snapshot: Optional[RiskSnapshotOut]
    signals: List[SignalReading]
    investigation: InvestigationDetail
    previous_decisions: List[DecisionBrief]
    decision: Optional[DecisionBrief]
    submission_notes: Optional[str]
    comments: Optional[str]
    review_notes: Optional[str]
    started_at: Optional[datetime]


class ReviewCounts(ApiModel):
    pending: int
    in_review: int
    completed: int


ReviewAction = Literal["approve", "modify", "reject", "request_investigation"]


class ReviewDecisionRequest(ApiModel):
    action: ReviewAction
    final_recommendation: Optional[str] = Field(None, max_length=5000)
    comments: str = Field(min_length=3, max_length=5000)
    review_notes: Optional[str] = Field(None, max_length=5000)

    @model_validator(mode="after")
    def _modify_needs_text(self) -> "ReviewDecisionRequest":
        if self.action == "modify" and not (self.final_recommendation or "").strip():
            raise ValueError("A modified recommendation is required")
        return self


# ---------------------------- Decisions ----------------------------

class DecisionListItem(ApiModel):
    id: int
    field_id: int
    field_code: str
    crop_type: str
    decision_type: DecisionType
    status: DecisionStatus
    reason: str
    final_recommendation: Optional[str]
    risk_score: Optional[float]
    risk_level: Optional[RiskLevel]
    confidence_score: Optional[float]
    decided_by: Optional[str]
    decided_at: datetime
    source: Literal["app", "pipeline"] = "app"
    action_type: Optional[str] = None
    trigger_source: Optional[str] = None
    treatment_outcome: Optional[str] = None
    agronomist_ref: Optional[str] = None
    action_date: Optional[date] = None
    season_year: Optional[int] = None


class DecisionDetail(DecisionListItem):
    field: FieldListItem
    snapshot: Optional[RiskSnapshotOut]
    signals: List[SignalReading]
    original_recommendation: Optional[str]
    comments: Optional[str]
    review_notes: Optional[str]
    review_id: Optional[int]
    investigation: Optional[InvestigationDetail]
    timeline: List[TimelineEvent]


class DecisionFilterOptions(ApiModel):
    trigger_sources: List[str]
    seasons: List[int]


class DecisionStatusUpdate(ApiModel):
    status: DecisionStatus


# ---------------------------- Sync ----------------------------

class SyncRunOut(ApiModel):
    id: int
    status: Literal["running", "success", "failed"]
    started_at: datetime
    finished_at: Optional[datetime]
    triggered_by: Optional[str]
    stats: dict
    error: Optional[str]
    trigger: str = "manual"


class SyncScheduleOut(ApiModel):
    enabled: bool
    interval_hours: int
    next_run_at: Optional[datetime]
    updated_at: Optional[datetime]
    updated_by: Optional[str]
    interval_options: List[int]


class SyncScheduleIn(ApiModel):
    enabled: bool
    interval_hours: int = Field(..., gt=0)
    # First run of the schedule; defaults to one interval from now.
    next_run_at: Optional[datetime] = None


class SyncStatus(ApiModel):
    configured: bool
    source: str
    last_run: Optional[SyncRunOut]
    last_success_at: Optional[datetime]
    # Admins only: masked view of the SNOWFLAKE_* variables the server loaded.
    env: Optional[dict[str, str]] = None
