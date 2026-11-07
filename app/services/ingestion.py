"""Ingestion of field-level risk outputs from the agricultural pipeline.

This is the single entry point for risk data — both the Snowflake sync
(app.services.snowflake_sync) and POST /api/fields/risk-snapshots go through
`ingest_records`.
"""

from typing import Iterable

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.base import utcnow
from app.models import Field, RiskSnapshot
from app.models.enums import RiskLevel
from app.schemas.risk import IngestResult, RiskRecordIn
from app.services import alert_rules
from app.services.constants import SIGNALS

SNAPSHOT_EXTRAS = (
    "assessment_id",
    "risk_lower_bound",
    "risk_upper_bound",
    "confidence_level",
    "dominant_driver",
    "is_provisional",
    "insufficient_data",
    "conflicting_signals",
    "dominant_pest",
    "dominant_disease",
    "gdd_direction",
    "model_version",
    "period_start",
    "period_end",
)


def ingest_records(db: Session, records: Iterable[RiskRecordIn], raise_alerts: bool = True, commit: bool = True) -> IngestResult:
    records = sorted(records, key=lambda r: (r.field_id, r.season_year, r.week_index))
    result = IngestResult(received=len(records), snapshots_created=0, snapshots_updated=0, fields_created=0, alerts_raised=0)

    # Prefetch everything the batch touches: two round-trips instead of two per record.
    codes = {r.field_id for r in records}
    fields = {f.field_code: f for f in db.scalars(select(Field).where(Field.field_code.in_(codes)))} if codes else {}
    existing = {}
    if fields:
        for s in db.scalars(select(RiskSnapshot).where(RiskSnapshot.field_id.in_([f.id for f in fields.values()]))):
            existing[(s.field_id, s.season_year, s.week_index)] = s
    latest = {f.field_code: f.latest_snapshot for f in fields.values()}

    for rec in records:
        field = fields.get(rec.field_id)
        if field is None:
            field = Field(
                field_code=rec.field_id,
                name=rec.field_name,
                region=rec.region,
                area_hectares=rec.area_hectares,
                crop_type=rec.crop_type,
                season_year=rec.season_year,
            )
            db.add(field)
            fields[rec.field_id] = field
            latest[rec.field_id] = None
            result.fields_created += 1

        snap = existing.get((field.id, rec.season_year, rec.week_index)) if field.id else None
        is_new = snap is None
        if is_new:
            snap = RiskSnapshot(field=field, season_year=rec.season_year, week_index=rec.week_index)
            db.add(snap)
            if field.id:
                existing[(field.id, rec.season_year, rec.week_index)] = snap

        missing = set(rec.missing_signals or [])
        snap.crop_type = rec.crop_type
        for d in SIGNALS:
            value = getattr(rec, d.value_attr)
            setattr(snap, d.value_attr, value)
            setattr(snap, d.missing_attr, d.key in missing or value is None)
        snap.overall_risk_score = rec.overall_risk_score
        snap.risk_level = (
            RiskLevel(rec.risk_level)
            if not isinstance(rec.risk_level, RiskLevel)
            else rec.risk_level
        )
        snap.confidence_score = rec.confidence_score
        snap.data_quality_score = rec.data_quality_score
        snap.data_quality_flags = rec.data_quality_flags
        for attr in SNAPSHOT_EXTRAS:
            setattr(snap, attr, getattr(rec, attr))
        snap.observed_at = rec.observed_at or utcnow()
        snap.ingested_at = utcnow()

        current = latest[rec.field_id]
        is_latest = current is None or (snap.season_year, snap.week_index) >= (current.season_year, current.week_index)
        if is_latest:
            previous = current if current is not None and current is not snap and current.season_year == snap.season_year else None
            field.latest_snapshot = snap
            field.crop_type = rec.crop_type
            field.season_year = rec.season_year
            latest[rec.field_id] = snap
            if is_new and raise_alerts:
                db.flush()
                result.alerts_raised += alert_rules.apply(db, field, snap, previous)

        if is_new:
            result.snapshots_created += 1
        else:
            result.snapshots_updated += 1

    db.flush()
    if commit:
        db.commit()
    return result
