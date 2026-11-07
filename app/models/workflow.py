from datetime import date, datetime
from typing import Any, Dict, List, Optional

from sqlalchemy import JSON, Boolean, Date, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UTCDateTime, utcnow
from app.models.enums import (
    AlertStatus,
    AlertType,
    DecisionStatus,
    DecisionType,
    EntryKind,
    InvestigationStatus,
    Priority,
    ReviewStatus,
    db_enum,
)
from app.models.field import Field, RiskSnapshot
from app.models.user import User


class Alert(TimestampMixin, Base):
    __tablename__ = "alerts"

    id: Mapped[int] = mapped_column(primary_key=True)
    field_id: Mapped[int] = mapped_column(ForeignKey("fields.id", ondelete="CASCADE"), index=True)
    snapshot_id: Mapped[Optional[int]] = mapped_column(ForeignKey("risk_snapshots.id", ondelete="SET NULL"))
    alert_type: Mapped[AlertType] = mapped_column(db_enum(AlertType, "alert_type"), index=True)
    priority: Mapped[Priority] = mapped_column(db_enum(Priority, "alert_priority"), index=True)
    status: Mapped[AlertStatus] = mapped_column(
        db_enum(AlertStatus, "alert_status"), default=AlertStatus.NEW, index=True
    )
    reason: Mapped[str] = mapped_column(String(500))
    risk_score: Mapped[Optional[float]] = mapped_column(Float)
    confidence_score: Mapped[Optional[float]] = mapped_column(Float)
    acknowledged_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    acknowledged_at: Mapped[Optional[datetime]] = mapped_column(UTCDateTime)
    resolved_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    resolved_at: Mapped[Optional[datetime]] = mapped_column(UTCDateTime)
    investigation_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("investigations.id", ondelete="SET NULL", use_alter=True)
    )

    field: Mapped[Field] = relationship()
    snapshot: Mapped[Optional[RiskSnapshot]] = relationship()
    acknowledged_by: Mapped[Optional[User]] = relationship(foreign_keys=[acknowledged_by_id])
    resolved_by: Mapped[Optional[User]] = relationship(foreign_keys=[resolved_by_id])


class Investigation(TimestampMixin, Base):
    __tablename__ = "investigations"

    id: Mapped[int] = mapped_column(primary_key=True)
    field_id: Mapped[int] = mapped_column(ForeignKey("fields.id", ondelete="CASCADE"), index=True)
    alert_id: Mapped[Optional[int]] = mapped_column(ForeignKey("alerts.id", ondelete="SET NULL"))
    snapshot_id: Mapped[Optional[int]] = mapped_column(ForeignKey("risk_snapshots.id", ondelete="SET NULL"))
    created_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    reason: Mapped[str] = mapped_column(String(500))
    findings: Mapped[Optional[str]] = mapped_column(Text)
    recommended_action: Mapped[Optional[str]] = mapped_column(Text)
    notes: Mapped[Optional[str]] = mapped_column(Text)
    priority: Mapped[Priority] = mapped_column(db_enum(Priority, "investigation_priority"))
    status: Mapped[InvestigationStatus] = mapped_column(
        db_enum(InvestigationStatus, "investigation_status"), default=InvestigationStatus.OPEN, index=True
    )
    closed_at: Mapped[Optional[datetime]] = mapped_column(UTCDateTime)

    field: Mapped[Field] = relationship()
    snapshot: Mapped[Optional[RiskSnapshot]] = relationship()
    created_by: Mapped[Optional[User]] = relationship()
    alert: Mapped[Optional[Alert]] = relationship(foreign_keys=[alert_id])
    entries: Mapped[List["InvestigationEntry"]] = relationship(
        back_populates="investigation", order_by="InvestigationEntry.created_at", cascade="all, delete-orphan"
    )
    reviews: Mapped[List["AgronomistReview"]] = relationship(
        back_populates="investigation", order_by="AgronomistReview.submitted_at"
    )


class InvestigationEntry(Base):
    """Observations, notes, recorded actions and escalations on an investigation."""

    __tablename__ = "investigation_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    investigation_id: Mapped[int] = mapped_column(
        ForeignKey("investigations.id", ondelete="CASCADE"), index=True
    )
    author_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    kind: Mapped[EntryKind] = mapped_column(db_enum(EntryKind, "entry_kind"))
    content: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    investigation: Mapped[Investigation] = relationship(back_populates="entries")
    author: Mapped[Optional[User]] = relationship()


class AgronomistReview(TimestampMixin, Base):
    __tablename__ = "agronomist_reviews"

    id: Mapped[int] = mapped_column(primary_key=True)
    investigation_id: Mapped[int] = mapped_column(
        ForeignKey("investigations.id", ondelete="CASCADE"), index=True
    )
    field_id: Mapped[int] = mapped_column(ForeignKey("fields.id", ondelete="CASCADE"), index=True)
    snapshot_id: Mapped[Optional[int]] = mapped_column(ForeignKey("risk_snapshots.id", ondelete="SET NULL"))
    submitted_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    reviewer_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    status: Mapped[ReviewStatus] = mapped_column(
        db_enum(ReviewStatus, "review_status"), default=ReviewStatus.PENDING, index=True
    )
    submission_notes: Mapped[Optional[str]] = mapped_column(Text)
    comments: Mapped[Optional[str]] = mapped_column(Text)
    review_notes: Mapped[Optional[str]] = mapped_column(Text)
    submitted_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    started_at: Mapped[Optional[datetime]] = mapped_column(UTCDateTime)
    completed_at: Mapped[Optional[datetime]] = mapped_column(UTCDateTime)

    investigation: Mapped[Investigation] = relationship(back_populates="reviews")
    field: Mapped[Field] = relationship()
    snapshot: Mapped[Optional[RiskSnapshot]] = relationship()
    submitted_by: Mapped[Optional[User]] = relationship(foreign_keys=[submitted_by_id])
    reviewer: Mapped[Optional[User]] = relationship(foreign_keys=[reviewer_id])
    decision: Mapped[Optional["Decision"]] = relationship(back_populates="review", uselist=False)


class Decision(TimestampMixin, Base):
    __tablename__ = "decisions"

    id: Mapped[int] = mapped_column(primary_key=True)
    field_id: Mapped[int] = mapped_column(ForeignKey("fields.id", ondelete="CASCADE"), index=True)
    review_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("agronomist_reviews.id", ondelete="SET NULL"), unique=True
    )
    investigation_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("investigations.id", ondelete="SET NULL"), index=True
    )
    # Risk state the decision was made against.
    snapshot_id: Mapped[Optional[int]] = mapped_column(ForeignKey("risk_snapshots.id", ondelete="SET NULL"))
    decision_type: Mapped[DecisionType] = mapped_column(db_enum(DecisionType, "decision_type"), index=True)
    status: Mapped[DecisionStatus] = mapped_column(
        db_enum(DecisionStatus, "decision_status"), default=DecisionStatus.ACTIVE
    )
    original_recommendation: Mapped[Optional[str]] = mapped_column(Text)
    final_recommendation: Mapped[Optional[str]] = mapped_column(Text)
    reason: Mapped[str] = mapped_column(Text)
    comments: Mapped[Optional[str]] = mapped_column(Text)
    decided_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    decided_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)

    # "app" = recorded through the review workflow; "pipeline" = imported from
    # Snowflake CLEANED_INTERVENTION_ACTIONS (agronomist decisions made in the field).
    source: Mapped[str] = mapped_column(String(16), default="app", index=True)
    external_id: Mapped[Optional[str]] = mapped_column(String(64), unique=True)
    action_type: Mapped[Optional[str]] = mapped_column(String(120))
    trigger_source: Mapped[Optional[str]] = mapped_column(String(64))
    treatment_outcome: Mapped[Optional[str]] = mapped_column(Text)
    agronomist_ref: Mapped[Optional[str]] = mapped_column(String(32))
    action_date: Mapped[Optional[date]] = mapped_column(Date)
    # Suggested decision shown to the agronomist when deciding (advisory; see review_suggestion).
    suggested_action: Mapped[Optional[str]] = mapped_column(String(32))
    suggestion: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON)

    field: Mapped[Field] = relationship()
    review: Mapped[Optional[AgronomistReview]] = relationship(back_populates="decision")
    investigation: Mapped[Optional[Investigation]] = relationship()
    snapshot: Mapped[Optional[RiskSnapshot]] = relationship()
    decided_by: Mapped[Optional[User]] = relationship()


class SyncRun(Base):
    """One Snowflake -> application sync."""

    __tablename__ = "sync_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    status: Mapped[str] = mapped_column(String(16), default="running", index=True)
    started_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
    finished_at: Mapped[Optional[datetime]] = mapped_column(UTCDateTime)
    triggered_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    stats: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict)
    error: Mapped[Optional[str]] = mapped_column(Text)
    # manual (admin button) | scheduled (sync schedule) | cli (python -m app.sync)
    trigger: Mapped[str] = mapped_column(String(16), default="manual", server_default="manual")

    triggered_by: Mapped[Optional[User]] = relationship()


class SyncSchedule(Base):
    """Recurring Snowflake sync; a single row (id=1) edited by admins."""

    __tablename__ = "sync_schedule"

    id: Mapped[int] = mapped_column(primary_key=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    interval_hours: Mapped[int] = mapped_column(Integer, default=24)
    next_run_at: Mapped[Optional[datetime]] = mapped_column(UTCDateTime)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)
    updated_by_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))

    updated_by: Mapped[Optional[User]] = relationship()
