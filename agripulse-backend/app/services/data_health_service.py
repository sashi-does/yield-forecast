from datetime import UTC, datetime, timedelta
from typing import Any, Dict, List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import NotFoundError
from app.models import Field, FieldEvidence, RiskSnapshot
from app.schemas.data_health import (
    ConfidenceImpactItem,
    FieldDataHealthOut,
    HealthIssue,
    HealthIssueCode,
    HealthStatus,
    IssueSeverity,
    SlaDayPoint,
    SourceHealth,
)


def _parse_iso(val: Any) -> Optional[datetime]:
    if not val:
        return None
    if isinstance(val, datetime):
        return val.replace(tzinfo=UTC) if val.tzinfo is None else val
    if isinstance(val, str):
        try:
            dt = datetime.fromisoformat(val.replace("Z", "+00:00"))
            return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt
        except Exception:
            return None
    return None


def _build_sla_timeline(
    last_updated: Optional[datetime],
    status: HealthStatus,
    now: datetime,
    days: int = 30,
) -> List[SlaDayPoint]:
    """Build a deterministic 30-day SLA availability and uptime sequence based on real observations."""
    timeline: List[SlaDayPoint] = []
    for i in range(days - 1, -1, -1):
        day_date = (now - timedelta(days=i)).date()
        date_str = day_date.isoformat()
        if status == HealthStatus.HEALTHY:
            is_avail = True
            score = 1.0
        elif status == HealthStatus.MISSING:
            is_avail = False
            score = 0.0
        elif status == HealthStatus.STALE:
            # Stale if before the last update date
            if last_updated and day_date <= last_updated.date():
                is_avail = True
                score = 0.95
            else:
                is_avail = False
                score = 0.2
        elif status == HealthStatus.INVALID:
            is_avail = True
            score = 0.4
        else:  # UNAVAILABLE
            is_avail = False
            score = 0.0

        timeline.append(
            SlaDayPoint(
                date=date_str,
                is_available=is_avail,
                quality_score=score,
            )
        )
    return timeline


def evaluate_field_data_health(
    db: Session, field_code: str, season_year: Optional[int] = None
) -> FieldDataHealthOut:
    """Compute comprehensive enterprise data health metrics across 5 primary states:
    HEALTHY, MISSING, INVALID, UNAVAILABLE, STALE.
    Includes SLA trend, root cause remediation, and confidence breakdown.
    """
    field = db.scalar(
        select(Field)
        .where(Field.field_code == field_code)
        .options(selectinload(Field.snapshots))
    )
    if not field:
        raise NotFoundError(f"Field {field_code} not found")

    active_season = season_year or field.season_year
    now = datetime.now(UTC)

    # Fetch snapshot for this season
    snapshots = [s for s in field.snapshots if s.season_year == active_season]
    latest_snap = max(snapshots, key=lambda s: s.week_index) if snapshots else field.latest_snapshot

    # Fetch FieldEvidence payload synced from Snowflake/Pipeline
    evidence_row = db.scalar(
        select(FieldEvidence).where(
            FieldEvidence.field_id == field.id,
            FieldEvidence.season_year == active_season,
        )
    )
    evidence = evidence_row.payload if evidence_row and evidence_row.payload else {}

    sources: List[SourceHealth] = []
    global_issues: List[HealthIssue] = []

    # -------------------------------------------------------------------------
    # 1. PEST SCOUTING HEALTH
    # -------------------------------------------------------------------------
    pest_obs = evidence.get("pest_observations") or []
    pest_issues: List[HealthIssue] = []
    pest_status = HealthStatus.HEALTHY
    latest_pest_date: Optional[datetime] = None
    pest_remediation: Optional[str] = None

    if not pest_obs:
        is_missing = latest_snap.pest_missing if latest_snap else True
        if is_missing:
            pest_status = HealthStatus.MISSING
            pest_remediation = "Schedule on-ground field scouting or sync mobile scout app logs."
            pest_issues.append(
                HealthIssue(
                    code=HealthIssueCode.DATA_MISSING,
                    message="No pest scouting observations recorded for this season.",
                    severity=IssueSeverity.WARNING,
                    impact="Pest risk cannot be verified; confidence reduced.",
                )
            )
        else:
            pest_status = HealthStatus.UNAVAILABLE
            pest_remediation = "Verify telemetry integration gateway credentials and mobile scout sync queue."
            pest_issues.append(
                HealthIssue(
                    code=HealthIssueCode.SOURCE_UNAVAILABLE,
                    message="Pest observation feed is currently unavailable.",
                    severity=IssueSeverity.WARNING,
                )
            )
    else:
        for idx, obs in enumerate(pest_obs):
            dt = _parse_iso(obs.get("OBSERVATION_DATE") or obs.get("observation_date"))
            if dt and (latest_pest_date is None or dt > latest_pest_date):
                latest_pest_date = dt
            count = obs.get("PEST_COUNT") if "PEST_COUNT" in obs else obs.get("pest_count")
            if count is not None and count < 0:
                pest_status = HealthStatus.INVALID
                pest_remediation = "Audit pest trap record values for negative count entry errors."
                pest_issues.append(
                    HealthIssue(
                        code=HealthIssueCode.INVALID_VALUE_RANGE,
                        message=f"Negative pest count detected in observation #{idx + 1}.",
                        severity=IssueSeverity.CRITICAL,
                    )
                )

        if latest_pest_date:
            days_old = (now - latest_pest_date).days
            if days_old > 21:
                pest_status = HealthStatus.STALE
                pest_remediation = f"Scouting report is {days_old} days old. Fresh field inspection required."
                pest_issues.append(
                    HealthIssue(
                        code=HealthIssueCode.DATA_STALE,
                        message=f"Last scouting was {days_old} days ago (exceeds 21-day freshness limit).",
                        severity=IssueSeverity.WARNING,
                    )
                )

    freshness_pest = (now - latest_pest_date).days if latest_pest_date else None
    pest_impact = (
        0.15 if pest_status in (HealthStatus.MISSING, HealthStatus.INVALID)
        else 0.05 if pest_status == HealthStatus.STALE
        else 0.0
    )
    sources.append(
        SourceHealth(
            source_key="pest_scouting",
            source_name="Pest Scouting Telemetry",
            status=pest_status,
            last_updated=latest_pest_date,
            record_count=len(pest_obs),
            freshness_days=freshness_pest,
            issues=pest_issues,
            confidence_impact=pest_impact,
            requires_review=pest_status in (HealthStatus.MISSING, HealthStatus.INVALID, HealthStatus.STALE),
            remediation_advice=pest_remediation,
            sla_timeline=_build_sla_timeline(latest_pest_date, pest_status, now),
        )
    )

    # -------------------------------------------------------------------------
    # 2. SATELLITE NDVI HEALTH
    # -------------------------------------------------------------------------
    ndvi_readings = evidence.get("ndvi_readings") or []
    ndvi_issues: List[HealthIssue] = []
    ndvi_status = HealthStatus.HEALTHY
    latest_ndvi_date: Optional[datetime] = None
    ndvi_remediation: Optional[str] = None

    if not ndvi_readings:
        is_missing = latest_snap.ndvi_missing if latest_snap else True
        ndvi_status = HealthStatus.MISSING if is_missing else HealthStatus.UNAVAILABLE
        ndvi_remediation = "Trigger Sentinel-2 / Landsat raster sync or check regional cloud mask filter."
        ndvi_issues.append(
            HealthIssue(
                code=HealthIssueCode.DATA_MISSING if is_missing else HealthIssueCode.SOURCE_UNAVAILABLE,
                message="No satellite NDVI canopy readings available for this field.",
                severity=IssueSeverity.WARNING,
                impact="Vegetation health and stress trend cannot be confirmed.",
            )
        )
    else:
        for idx, r in enumerate(ndvi_readings):
            dt = _parse_iso(r.get("ACQUISITION_DATE") or r.get("acquisition_date"))
            if dt and (latest_ndvi_date is None or dt > latest_ndvi_date):
                latest_ndvi_date = dt
            val = r.get("NDVI_VALUE") if "NDVI_VALUE" in r else r.get("ndvi_value")
            if val is not None and (val < -1.0 or val > 1.0):
                ndvi_status = HealthStatus.INVALID
                ndvi_remediation = "Recalibrate radiometric normalization bands to clamp NDVI between -1.0 and 1.0."
                ndvi_issues.append(
                    HealthIssue(
                        code=HealthIssueCode.INVALID_VALUE_RANGE,
                        message=f"Out-of-range NDVI value ({val}) in reading #{idx + 1}.",
                        severity=IssueSeverity.CRITICAL,
                    )
                )

        if latest_ndvi_date:
            days_old = (now - latest_ndvi_date).days
            if days_old > 16:
                ndvi_status = HealthStatus.STALE
                ndvi_remediation = f"Canopy scan is {days_old} days old. Cloud cover may have blocked optical passes."
                ndvi_issues.append(
                    HealthIssue(
                        code=HealthIssueCode.DATA_STALE,
                        message=f"Latest satellite pass is {days_old} days old.",
                        severity=IssueSeverity.WARNING,
                    )
                )

    freshness_ndvi = (now - latest_ndvi_date).days if latest_ndvi_date else None
    ndvi_impact = (
        0.20 if ndvi_status in (HealthStatus.MISSING, HealthStatus.INVALID)
        else 0.05 if ndvi_status == HealthStatus.STALE
        else 0.0
    )
    sources.append(
        SourceHealth(
            source_key="satellite_ndvi",
            source_name="Satellite NDVI Imagery",
            status=ndvi_status,
            last_updated=latest_ndvi_date,
            record_count=len(ndvi_readings),
            freshness_days=freshness_ndvi,
            issues=ndvi_issues,
            confidence_impact=ndvi_impact,
            requires_review=ndvi_status != HealthStatus.HEALTHY,
            remediation_advice=ndvi_remediation,
            sla_timeline=_build_sla_timeline(latest_ndvi_date, ndvi_status, now),
        )
    )

    # -------------------------------------------------------------------------
    # 3. WEATHER TELEMETRY HEALTH
    # -------------------------------------------------------------------------
    weather_records = evidence.get("weather") or []
    weather_issues: List[HealthIssue] = []
    weather_status = HealthStatus.HEALTHY
    latest_weather_date: Optional[datetime] = None
    weather_remediation: Optional[str] = None

    if not weather_records:
        weather_status = HealthStatus.MISSING
        weather_remediation = "Check IoT weather station battery/mesh gateway or fall back to NOAA/ECMWF grid."
        weather_issues.append(
            HealthIssue(
                code=HealthIssueCode.DATA_MISSING,
                message="No weekly weather or temperature observations recorded.",
                severity=IssueSeverity.WARNING,
            )
        )
    else:
        for idx, w in enumerate(weather_records):
            dt = _parse_iso(w.get("WEEK_START") or w.get("week_start"))
            if dt and (latest_weather_date is None or dt > latest_weather_date):
                latest_weather_date = dt
            precip = w.get("TOTAL_PRECIPITATION_INCHES") if "TOTAL_PRECIPITATION_INCHES" in w else w.get("total_precipitation_inches")
            if precip is not None and precip < 0:
                weather_status = HealthStatus.INVALID
                weather_remediation = "Sensor calibration error: Rain gauge transmitted negative precipitation."
                weather_issues.append(
                    HealthIssue(
                        code=HealthIssueCode.INVALID_VALUE_RANGE,
                        message=f"Negative rainfall ({precip} in) in record #{idx + 1}.",
                        severity=IssueSeverity.CRITICAL,
                    )
                )

    freshness_weather = (now - latest_weather_date).days if latest_weather_date else None
    weather_impact = 0.15 if weather_status != HealthStatus.HEALTHY else 0.0
    sources.append(
        SourceHealth(
            source_key="weather_telemetry",
            source_name="Weather & Climate Station",
            status=weather_status,
            last_updated=latest_weather_date,
            record_count=len(weather_records),
            freshness_days=freshness_weather,
            issues=weather_issues,
            confidence_impact=weather_impact,
            requires_review=weather_status != HealthStatus.HEALTHY,
            remediation_advice=weather_remediation,
            sla_timeline=_build_sla_timeline(latest_weather_date, weather_status, now),
        )
    )

    # -------------------------------------------------------------------------
    # 4. DISEASE ASSESSMENT HEALTH
    # -------------------------------------------------------------------------
    disease_records = evidence.get("disease_assessments") or []
    disease_issues: List[HealthIssue] = []
    disease_status = HealthStatus.HEALTHY
    latest_disease_date: Optional[datetime] = None
    disease_remediation: Optional[str] = None

    if not disease_records and latest_snap and latest_snap.weather_disease_missing:
        disease_status = HealthStatus.MISSING
        disease_remediation = "Run microclimate epidemiological model to regenerate disease pressure index."
        disease_issues.append(
            HealthIssue(
                code=HealthIssueCode.DATA_MISSING,
                message="Disease assessment model outputs absent for current week.",
                severity=IssueSeverity.INFO,
            )
        )
    elif disease_records:
        for d_item in disease_records:
            dt = _parse_iso(d_item.get("ASSESSMENT_DATE") or d_item.get("assessment_date"))
            if dt and (latest_disease_date is None or dt > latest_disease_date):
                latest_disease_date = dt

    freshness_disease = (now - latest_disease_date).days if latest_disease_date else None
    disease_impact = 0.10 if disease_status == HealthStatus.MISSING else 0.0
    sources.append(
        SourceHealth(
            source_key="disease_models",
            source_name="Disease Risk Models",
            status=disease_status,
            last_updated=latest_disease_date,
            record_count=len(disease_records),
            freshness_days=freshness_disease,
            issues=disease_issues,
            confidence_impact=disease_impact,
            requires_review=disease_status != HealthStatus.HEALTHY,
            remediation_advice=disease_remediation,
            sla_timeline=_build_sla_timeline(latest_disease_date, disease_status, now),
        )
    )

    # -------------------------------------------------------------------------
    # 5. SOIL & BASELINE HEALTH
    # -------------------------------------------------------------------------
    soil_issues: List[HealthIssue] = []
    soil_status = HealthStatus.HEALTHY
    soil_remediation: Optional[str] = None

    if not field.soil_type:
        soil_status = HealthStatus.MISSING
        soil_remediation = "Update field profile with USDA/SSURGO soil series classification."
        soil_issues.append(
            HealthIssue(
                code=HealthIssueCode.DATA_MISSING,
                message="Field soil classification type is unmapped.",
                severity=IssueSeverity.INFO,
            )
        )
    if field.historical_yield_baseline is not None and field.historical_yield_baseline <= 0:
        soil_status = HealthStatus.INVALID
        soil_remediation = "Correct historical yield benchmark in farm registry."
        soil_issues.append(
            HealthIssue(
                code=HealthIssueCode.INVALID_VALUE_RANGE,
                message=f"Invalid historical yield baseline ({field.historical_yield_baseline}).",
                severity=IssueSeverity.WARNING,
            )
        )

    soil_impact = 0.05 if soil_status != HealthStatus.HEALTHY else 0.0
    sources.append(
        SourceHealth(
            source_key="soil_baseline",
            source_name="Soil & Baseline Agronomy",
            status=soil_status,
            last_updated=_parse_iso(field.updated_at),
            record_count=1 if field.soil_type else 0,
            freshness_days=None,
            issues=soil_issues,
            confidence_impact=soil_impact,
            requires_review=soil_status == HealthStatus.INVALID,
            remediation_advice=soil_remediation,
            sla_timeline=_build_sla_timeline(_parse_iso(field.updated_at), soil_status, now),
        )
    )

    # -------------------------------------------------------------------------
    # AGGREGATE OVERALL DATA HEALTH & CONFIDENCE BREAKDOWN
    # -------------------------------------------------------------------------
    missing_count = sum(1 for s in sources if s.status == HealthStatus.MISSING)
    invalid_count = sum(1 for s in sources if s.status == HealthStatus.INVALID)
    stale_count = sum(1 for s in sources if s.status == HealthStatus.STALE)

    if invalid_count > 0:
        overall_status = HealthStatus.INVALID
        global_issues.append(
            HealthIssue(
                code=HealthIssueCode.DATA_INVALID,
                message=f"{invalid_count} data source(s) contain invalid or out-of-bounds telemetry.",
                severity=IssueSeverity.CRITICAL,
            )
        )
    elif missing_count >= 2:
        overall_status = HealthStatus.MISSING
        global_issues.append(
            HealthIssue(
                code=HealthIssueCode.DATA_MISSING,
                message="Multiple critical input streams are missing. Prediction confidence is degraded.",
                severity=IssueSeverity.WARNING,
            )
        )
    elif stale_count > 0:
        overall_status = HealthStatus.STALE
    elif missing_count == 1:
        overall_status = HealthStatus.HEALTHY
    else:
        overall_status = HealthStatus.HEALTHY

    # Calculate Confidence Breakdown
    base_confidence = 0.95
    breakdown: List[ConfidenceImpactItem] = []
    total_penalty = 0.0

    for s in sources:
        impact = s.confidence_impact or 0.0
        if impact > 0:
            total_penalty += impact
            reason_str = (
                f"{s.source_name} is {s.status.value}"
                if not s.issues
                else f"{s.source_name}: {s.issues[0].message}"
            )
            breakdown.append(
                ConfidenceImpactItem(
                    source_key=s.source_key,
                    source_name=s.source_name,
                    impact_pct=round(impact, 2),
                    reason=reason_str,
                )
            )

    quality_score = max(0.0, min(1.0, 1.0 - total_penalty))
    adjusted_confidence = max(0.30, round(base_confidence - total_penalty, 2))
    confidence_degraded = total_penalty > 0.10
    is_sync_recommended = overall_status in (HealthStatus.MISSING, HealthStatus.STALE, HealthStatus.INVALID)

    return FieldDataHealthOut(
        field_code=field.field_code,
        season_year=active_season,
        overall_status=overall_status,
        overall_quality_score=round(quality_score, 2),
        confidence_degraded=confidence_degraded,
        missing_data_count=missing_count,
        invalid_data_count=invalid_count,
        stale_data_count=stale_count,
        evaluated_at=now,
        sources=sources,
        global_issues=global_issues,
        confidence_impact_breakdown=breakdown,
        base_confidence=base_confidence,
        adjusted_confidence=adjusted_confidence,
        is_sync_recommended=is_sync_recommended,
    )

