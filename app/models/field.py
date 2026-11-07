from datetime import date, datetime
from typing import Any, Dict, List, Optional

from sqlalchemy import JSON, Boolean, Date, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UTCDateTime, utcnow
from app.models.enums import FieldStatus, RiskLevel, db_enum


class Field(TimestampMixin, Base):
    __tablename__ = "fields"

    id: Mapped[int] = mapped_column(primary_key=True)
    field_code: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    name: Mapped[Optional[str]] = mapped_column(String(120))
    region: Mapped[Optional[str]] = mapped_column(String(120))
    area_hectares: Mapped[Optional[float]] = mapped_column(Float)
    crop_type: Mapped[str] = mapped_column(String(64), index=True)
    season_year: Mapped[int] = mapped_column(Integer, index=True)
    status: Mapped[FieldStatus] = mapped_column(
        db_enum(FieldStatus, "field_status"), default=FieldStatus.MONITORING
    )
    # Agronomic context from Snowflake FIELD_SEASON_CONTEXT / CLEANED_FIELDS.
    acreage: Mapped[Optional[float]] = mapped_column(Float)
    crop_variety: Mapped[Optional[str]] = mapped_column(String(120))
    soil_type: Mapped[Optional[str]] = mapped_column(String(64))
    planting_date: Mapped[Optional[date]] = mapped_column(Date)
    harvest_date: Mapped[Optional[date]] = mapped_column(Date)
    winter_severity: Mapped[Optional[str]] = mapped_column(String(32))
    historical_yield_baseline: Mapped[Optional[float]] = mapped_column(Float)
    # Pointer to the most recent pipeline output, maintained on ingestion.
    latest_snapshot_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("risk_snapshots.id", use_alter=True, ondelete="SET NULL")
    )

    latest_snapshot: Mapped[Optional["RiskSnapshot"]] = relationship(
        foreign_keys=[latest_snapshot_id], post_update=True
    )
    snapshots: Mapped[List["RiskSnapshot"]] = relationship(
        back_populates="field",
        foreign_keys="RiskSnapshot.field_id",
        order_by="RiskSnapshot.week_index",
        cascade="all, delete-orphan",
    )


class RiskSnapshot(Base):
    """One row of output from the agricultural risk pipeline (field x season x week).

    Values are stored exactly as produced by the pipeline (0..1 floats). The API
    never recomputes them.
    """

    __tablename__ = "risk_snapshots"
    __table_args__ = (UniqueConstraint("field_id", "season_year", "week_index", name="field_week"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    field_id: Mapped[int] = mapped_column(ForeignKey("fields.id", ondelete="CASCADE"), index=True)
    season_year: Mapped[int] = mapped_column(Integer)
    week_index: Mapped[int] = mapped_column(Integer)
    crop_type: Mapped[str] = mapped_column(String(64))

    pest_risk: Mapped[Optional[float]] = mapped_column(Float)
    gdd_risk: Mapped[Optional[float]] = mapped_column(Float)
    weather_disease_risk: Mapped[Optional[float]] = mapped_column(Float)
    ndvi_stress: Mapped[Optional[float]] = mapped_column(Float)
    historical_deviation_risk: Mapped[Optional[float]] = mapped_column(Float)

    overall_risk_score: Mapped[float] = mapped_column(Float, index=True)
    risk_level: Mapped[RiskLevel] = mapped_column(db_enum(RiskLevel, "risk_level"), index=True)
    confidence_score: Mapped[float] = mapped_column(Float, index=True)

    pest_missing: Mapped[bool] = mapped_column(Boolean, default=False)
    gdd_missing: Mapped[bool] = mapped_column(Boolean, default=False)
    weather_disease_missing: Mapped[bool] = mapped_column(Boolean, default=False)
    ndvi_missing: Mapped[bool] = mapped_column(Boolean, default=False)
    historical_deviation_missing: Mapped[bool] = mapped_column(Boolean, default=False)

    data_quality_score: Mapped[Optional[float]] = mapped_column(Float)
    # e.g. {"ndvi": "cloud_cover", "pest": "stale"} — free-form flags from the pipeline
    data_quality_flags: Mapped[Dict[str, str]] = mapped_column(JSON, default=dict)

    # Extra context carried over from FIELD_RISK_CONFIDENCE_SCORECARD_PB.
    assessment_id: Mapped[Optional[str]] = mapped_column(String(64))
    risk_lower_bound: Mapped[Optional[float]] = mapped_column(Float)
    risk_upper_bound: Mapped[Optional[float]] = mapped_column(Float)
    confidence_level: Mapped[Optional[str]] = mapped_column(String(16))
    dominant_driver: Mapped[Optional[str]] = mapped_column(String(32))
    is_provisional: Mapped[Optional[bool]] = mapped_column(Boolean)
    insufficient_data: Mapped[bool] = mapped_column(Boolean, default=False)
    conflicting_signals: Mapped[Optional[bool]] = mapped_column(Boolean)
    dominant_pest: Mapped[Optional[str]] = mapped_column(String(120))
    dominant_disease: Mapped[Optional[str]] = mapped_column(String(120))
    gdd_direction: Mapped[Optional[str]] = mapped_column(String(16))
    model_version: Mapped[Optional[str]] = mapped_column(String(64))
    period_start: Mapped[Optional[date]] = mapped_column(Date)
    period_end: Mapped[Optional[date]] = mapped_column(Date)

    observed_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    ingested_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)

    field: Mapped[Field] = relationship(back_populates="snapshots", foreign_keys=[field_id])


class FieldEvidence(Base):
    """Per field-season evidence pulled from Snowflake (scouting, NDVI, weather,
    disease, yield forecast, season intelligence). Shaped once at sync time."""

    __tablename__ = "field_evidence"
    __table_args__ = (UniqueConstraint("field_id", "season_year", name="field_season"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    field_id: Mapped[int] = mapped_column(ForeignKey("fields.id", ondelete="CASCADE"), index=True)
    season_year: Mapped[int] = mapped_column(Integer)
    payload: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict)
    synced_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
