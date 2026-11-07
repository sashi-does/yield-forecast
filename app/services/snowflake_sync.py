"""Snowflake -> application sync.

Source tables (YIELD_FORECAST_DB.POD_VERTEX), chosen for completeness and typing:

    FIELD_SEASON_CONTEXT               field metadata per season (typed)
    CLEANED_FIELDS                     historical average yield baseline
    FIELD_RISK_CONFIDENCE_SCORECARD_PB weekly risk + confidence (one row per field/season/week)
    CLEANED_INTERVENTION_ACTIONS       agronomist decisions recorded in the field
    CLEANED_PEST_SCOUTING_OBSERVATIONS, CLEANED_SATELLITE_NDVI_READINGS,
    CLEANED_WEEKLY_WEATHER, DISEASE_RISK_SCORES, CLEANED_HISTORICAL_YIELD,
    YIELD_FORECAST_RESULT, SEASON_INTELLIGENCE_STATE
                                       per-field evidence for investigation

FIELD_RISK_CONFIDENCE_ASSESSMENT is *not* used: it contains rows with an empty
FIELD_ID and UNKNOWN crop type, while the scorecard has the same signals with
statuses, bounds and dominant driver. Scores in the scorecard are 0..100 and
are scaled to the application's 0..1 convention; nothing is recomputed.

The sync is idempotent: re-running it updates rows in place.
"""

import logging
from collections import defaultdict
from collections.abc import Iterable
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ConflictError
from app.db.base import utcnow
from app.integrations import snowflake
from app.models import Decision, Field, FieldEvidence, RiskSnapshot, SyncRun, User
from app.models.enums import DecisionStatus, DecisionType, RiskLevel
from app.schemas.risk import RiskRecordIn
from app.services.ingestion import ingest_records

logger = logging.getLogger(__name__)

ACRE_TO_HECTARE = 0.404686

DRIVER_KEYS = {
    "PEST": "pest",
    "GDD": "gdd",
    "WEATHER_DISEASE": "weather_disease",
    "NDVI": "ndvi",
    "HISTORICAL": "historical_deviation",
}
# scorecard column prefix -> (application signal key, value column, status column)
SIGNAL_COLUMNS = [
    ("pest", "PEST_RISK_SCORE", "PEST_STATUS"),
    ("gdd", "GDD_RISK_SCORE", "GDD_STATUS"),
    ("weather_disease", "WEATHER_DISEASE_RISK_SCORE", "WEATHER_DISEASE_STATUS"),
    ("ndvi", "NDVI_STRESS_SCORE", "NDVI_STATUS"),
    ("historical_deviation", "HISTORICAL_DEVIATION_RISK_SCORE", "HISTORICAL_STATUS"),
]
LEVELS = {
    "LOW": RiskLevel.LOW,
    "MODERATE": RiskLevel.MEDIUM,
    "MEDIUM": RiskLevel.MEDIUM,
    "HIGH": RiskLevel.HIGH,
    "CRITICAL": RiskLevel.HIGH,
}
# The scorecard's own banding (LOW < 25 <= MODERATE < 50 <= HIGH); only used to place
# INSUFFICIENT_DATA rows, which keep an explicit `insufficient_data` flag.
BAND_MEDIUM, BAND_HIGH = 0.25, 0.5


# ----------------------------------------------------------------- helpers


def _num(v: Any) -> float | None:
    if v is None:
        return None
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    return f if f == f else None  # drop NaN


def _text(v: Any) -> str | None:
    if v is None:
        return None
    s = " ".join(str(v).split())  # source text has stray double spaces ("Boone  County, IN")
    return s if s and s.upper() not in ("N/A", "NA", "NONE", "NULL", "UNKNOWN", "-") else None


def _date(v: Any) -> date | None:
    if v is None:
        return None
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    s = _text(v)
    if not s:
        return None
    try:
        return date.fromisoformat(s[:10])
    except ValueError:
        return None


def _iso(v: Any) -> str | None:
    d = _date(v)
    return d.isoformat() if d else None


def _ratio(v: Any) -> float | None:
    """0..100 -> 0..1, clamped."""
    f = _num(v)
    return None if f is None else round(min(max(f / 100.0, 0.0), 1.0), 6)


def _crop(v: Any) -> str:
    s = (_text(v) or "Unknown").strip()
    return s[:1].upper() + s[1:].lower()


def _flag(v: Any) -> bool | None:
    s = _text(v)
    if s is None:
        return None
    return s.upper() in ("Y", "YES", "TRUE", "1")


def _to_utc(d: date | None, hour: int = 12) -> datetime | None:
    return datetime(d.year, d.month, d.day, hour, tzinfo=UTC) if d else None


# ----------------------------------------------------------------- extract


def _q(conn, sql: str) -> list[dict[str, Any]]:
    return snowflake.fetch(conn, sql)


def extract(conn) -> dict[str, list[dict[str, Any]]]:
    return {
        "scorecard": _q(
            conn, "SELECT * FROM FIELD_RISK_CONFIDENCE_SCORECARD_PB WHERE FIELD_ID IS NOT NULL"
        ),
        "context": _q(conn, "SELECT * FROM FIELD_SEASON_CONTEXT WHERE FIELD_ID IS NOT NULL"),
        "fields": _q(conn, "SELECT * FROM CLEANED_FIELDS WHERE FIELD_ID IS NOT NULL"),
        "interventions": _q(
            conn, "SELECT * FROM CLEANED_INTERVENTION_ACTIONS WHERE FIELD_ID IS NOT NULL"
        ),
        "pest": _q(
            conn, "SELECT * FROM CLEANED_PEST_SCOUTING_OBSERVATIONS WHERE FIELD_ID IS NOT NULL"
        ),
        "ndvi": _q(
            conn, "SELECT * FROM CLEANED_SATELLITE_NDVI_READINGS WHERE FIELD_ID IS NOT NULL"
        ),
        "weather": _q(conn, "SELECT * FROM CLEANED_WEEKLY_WEATHER WHERE FIELD_ID IS NOT NULL"),
        "disease": _q(conn, "SELECT * FROM DISEASE_RISK_SCORES WHERE FIELD_ID IS NOT NULL"),
        "yield_history": _q(
            conn, "SELECT * FROM CLEANED_HISTORICAL_YIELD WHERE FIELD_ID IS NOT NULL"
        ),
        "yield_forecast": _q(
            conn, "SELECT * FROM YIELD_FORECAST_RESULT WHERE FIELD_ID IS NOT NULL"
        ),
        "intelligence": _q(
            conn, "SELECT * FROM SEASON_INTELLIGENCE_STATE WHERE FIELD_ID IS NOT NULL"
        ),
        "shap_explanations": _q(
            conn, "SELECT * FROM YIELD_FORECAST_SHAP_EXPLANATIONS WHERE FIELD_ID IS NOT NULL"
        ),
    }


# ----------------------------------------------------------------- transform


def scorecard_row_result(row: dict[str, Any]) -> tuple[RiskRecordIn | None, str | None]:
    field_id = _text(row.get("FIELD_ID"))
    season = _num(row.get("SEASON_YEAR"))
    week = _num(row.get("WEEK_INDEX"))
    overall = _ratio(row.get("OVERALL_RISK_SCORE"))
    confidence = _ratio(row.get("CONFIDENCE_SCORE"))
    if not field_id or season is None or week is None or overall is None or confidence is None:
        return None, "missing_required_fields"

    raw_level = (_text(row.get("RISK_LEVEL")) or "").upper()
    if raw_level == "NO_DATA":
        return None, "no_data"

    insufficient = raw_level == "INSUFFICIENT_DATA"
    if insufficient:
        level = (
            RiskLevel.HIGH
            if overall >= BAND_HIGH
            else RiskLevel.MEDIUM
            if overall >= BAND_MEDIUM
            else RiskLevel.LOW
        )
    elif raw_level in LEVELS:
        level = LEVELS[raw_level]
    else:
        return None, f"unknown_risk_level_{raw_level}" if raw_level else "missing_risk_level"

    values: dict[str, float | None] = {}
    missing: list[str] = []
    flags: dict[str, str] = {}
    for key, value_col, status_col in SIGNAL_COLUMNS:
        status = (_text(row.get(status_col)) or "MISSING").upper()
        value = _ratio(row.get(value_col))
        if status == "MISSING" or value is None:
            missing.append(key)
            value = None
        elif status != "OK":
            flags[key] = status.lower()
        values[key] = value
    if insufficient:
        flags["overall"] = "insufficient_data"
    elif raw_level == "CRITICAL":
        flags["raw_risk_level"] = "CRITICAL"

    period_end = _date(row.get("PERIOD_END_DATE"))
    provisional_raw = row.get("IS_PROVISIONAL")
    provisional = provisional_raw if isinstance(provisional_raw, bool) else _flag(provisional_raw)
    conflicting_raw = row.get("CONFLICTING_SIGNALS_FLAG")
    conflicting = conflicting_raw if isinstance(conflicting_raw, bool) else _flag(conflicting_raw)

    return (
        RiskRecordIn.model_validate(
            dict(
                field_id=field_id,
                season_year=int(season),
                week_index=int(week),
                crop_type=_crop(row.get("CROP_TYPE")),
                pest_risk=values["pest"],
                gdd_risk=values["gdd"],
                weather_disease_risk=values["weather_disease"],
                ndvi_stress=values["ndvi"],
                historical_deviation_risk=values["historical_deviation"],
                overall_risk_score=overall,
                risk_level=level,
                confidence_score=confidence,
                missing_signals=missing,
                data_quality_score=_ratio(row.get("AVAILABLE_WEIGHT_PCT")),
                data_quality_flags=flags,
                observed_at=_to_utc(period_end),
                assessment_id=_text(row.get("ASSESSMENT_ID")),
                risk_lower_bound=_ratio(row.get("OVERALL_RISK_LOWER_BOUND")),
                risk_upper_bound=_ratio(row.get("OVERALL_RISK_UPPER_BOUND")),
                confidence_level=_text(row.get("CONFIDENCE_LEVEL")),
                dominant_driver=DRIVER_KEYS.get((_text(row.get("DOMINANT_RISK_DRIVER")) or "").upper()),
                is_provisional=provisional,
                insufficient_data=insufficient,
                conflicting_signals=conflicting,
                dominant_pest=_text(row.get("DOMINANT_PEST")),
                dominant_disease=_text(row.get("DOMINANT_DISEASE")),
                gdd_direction=_text(row.get("GDD_DIRECTION")),
                model_version=_text(row.get("MODEL_VERSION")),
                period_start=_date(row.get("PERIOD_START_DATE")),
                period_end=period_end,
            )
        ),
        None,
    )


def scorecard_to_record(row: dict[str, Any]) -> RiskRecordIn | None:
    rec, _ = scorecard_row_result(row)
    return rec


def _by_field(rows: Iterable[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    out: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        fid = _text(r.get("FIELD_ID"))
        if fid:
            out[fid].append(r)
    return out


def _season_of(r: dict[str, Any], *date_cols: str) -> int | None:
    s = _num(r.get("SEASON_YEAR"))
    if s is not None:
        return int(s)
    for col in date_cols:
        d = _date(r.get(col))
        if d:
            return d.year
    return None


def build_evidence(
    field_code: str, season: int, data: dict[str, dict[str, list[dict[str, Any]]]]
) -> dict[str, Any]:
    def rows(kind: str, *date_cols: str):
        return [r for r in data[kind].get(field_code, []) if _season_of(r, *date_cols) == season]

    pest = sorted(
        rows("pest", "SCOUT_DATE"), key=lambda r: _iso(r.get("SCOUT_DATE")) or "", reverse=True
    )
    ndvi = sorted(rows("ndvi", "IMAGE_DATE"), key=lambda r: _iso(r.get("IMAGE_DATE")) or "")
    weather = sorted(
        rows("weather", "WEEK_START_DATE"), key=lambda r: _iso(r.get("WEEK_START_DATE")) or ""
    )
    disease = sorted(
        rows("disease", "ASSESSMENT_DATE"),
        key=lambda r: _iso(r.get("ASSESSMENT_DATE")) or "",
        reverse=True,
    )
    forecasts = sorted(
        rows("yield_forecast"), key=lambda r: _num(r.get("WEEK_INDEX")) or -1, reverse=True
    )
    intel = sorted(
        rows("intelligence"), key=lambda r: _num(r.get("WEEK_INDEX")) or -1, reverse=True
    )
    shaps = sorted(
        rows("shap_explanations"), key=lambda r: _num(r.get("WEEK_INDEX")) or -1, reverse=True
    )
    # CLEANED_HISTORICAL_YIELD contains exact duplicate rows; keep one per season.
    by_season: dict = {}
    for r in data["yield_history"].get(field_code, []):
        by_season.setdefault(_num(r.get("SEASON_YEAR")), r)
    yields = [by_season[k] for k in sorted(k for k in by_season if k)]

    f = forecasts[0] if forecasts else None
    i = intel[0] if intel else None

    shap_list: list[dict[str, Any]] = []
    if f and "shap_explanations" in data:
        f_week = _num(f.get("WEEK_INDEX"))
        matching_shaps = [s for s in shaps if _num(s.get("WEEK_INDEX")) == f_week]
        s_row = matching_shaps[0] if matching_shaps else (shaps[0] if shaps else None)
        if s_row:
            for k in range(1, 6):
                feat = _text(s_row.get(f"TOP_FEATURE_{k}"))
                val = _num(s_row.get(f"TOP_SHAP_{k}"))
                if feat is not None and val is not None:
                    shap_list.append({"feature": feat, "impact": val})
    return {
        "pest_observations": [
            {
                "id": _text(r.get("OBSERVATION_ID")),
                "date": _iso(r.get("SCOUT_DATE")),
                "pest": _text(r.get("PEST_TYPE")),
                "life_stage": _text(r.get("LIFE_STAGE")),
                "count": _num(r.get("COUNT_PER_UNIT")),
                "unit": _text(r.get("OBSERVATION_UNIT")),
                "threshold": _num(r.get("ECONOMIC_THRESHOLD")),
                "injury_level": _num(r.get("ECONOMIC_INJURY_LEVEL")),
                "threshold_exceeded": _flag(r.get("THRESHOLD_EXCEEDED")),
                "et_ratio": _num(r.get("PEST_ET_RATIO")),
                "growth_rate": _num(r.get("PEST_GROWTH_RATE")),
            }
            for r in pest
        ],
        "ndvi_readings": [
            {
                "date": _iso(r.get("IMAGE_DATE")),
                "ndvi": _num(r.get("NDVI_VALUE")),
                "change": _num(r.get("NDVI_CHANGE")),
                "stress": _flag(r.get("STRESS_FLAG")),
                "cloud_cover_pct": _num(r.get("CLOUD_COVER_PCT")),
            }
            for r in ndvi
        ],
        "weather": [
            {
                "week_start": _iso(r.get("WEEK_START_DATE")),
                "temp_high_f": _num(r.get("AVG_TEMP_HIGH_F")),
                "temp_low_f": _num(r.get("AVG_TEMP_LOW_F")),
                "temp_avg_f": _num(r.get("AVG_TEMP_F")),
                "humidity_pct": _num(r.get("AVG_HUMIDITY_PCT")),
                "rainfall_in": _num(r.get("TOTAL_RAINFALL_IN")),
                "leaf_wetness_hours": _num(r.get("AVG_LEAF_WETNESS_HOURS")),
                "gdd": _num(r.get("GDD")),
            }
            for r in weather
        ],
        "disease_assessments": [
            {
                "id": _text(r.get("ASSESSMENT_ID")),
                "date": _iso(r.get("ASSESSMENT_DATE")),
                "disease": _text(r.get("DISEASE")),
                "risk_level": _text(r.get("RISK_LEVEL")),
                "risk_score": _num(r.get("DISEASE_RISK_SCORE")),
                "severity_pct": _num(r.get("DISEASE_SEVERITY_VALUE")),
                "confidence": _num(r.get("CONFIDENCE_VALUE")),
                "trigger": _text(r.get("KEY_WEATHER_TRIGGER")),
                "model_basis": _text(r.get("RISK_MODEL_BASIS")),
            }
            for r in disease
        ],
        "yield_history": [
            {
                "season_year": int(_num(r.get("SEASON_YEAR")) or 0),
                "actual_yield": _num(r.get("ACTUAL_YIELD_BU_ACRE")),
                "unit": _text(r.get("YIELD_UNIT")) or "bu/acre",
                "status": _text(r.get("YIELD_DATA_STATUS")),
            }
            for r in yields
            if _num(r.get("SEASON_YEAR"))
        ],
        "yield_forecast": (
            {
                "week_index": int(_num(f.get("WEEK_INDEX")) or 0),
                "forecast": _num(f.get("FORECAST_YIELD")),
                "predicted_yield": _num(f.get("FORECAST_YIELD")),
                "unit": "bu/acre",
                "lower": _num(f.get("FORECAST_LOWER_BOUND")),
                "upper": _num(f.get("FORECAST_UPPER_BOUND")),
                "confidence": _num(f.get("FORECAST_CONFIDENCE")),
                "status": _text(f.get("FORECAST_STATUS")),
                "model": _text(f.get("MODEL_NAME")),
                "model_version": _text(f.get("MODEL_VERSION")),
                "data_completeness": _num(f.get("DATA_COMPLETENESS")),
                "generated_at": f.get("FORECAST_GENERATED_AT").isoformat()
                if isinstance(f.get("FORECAST_GENERATED_AT"), datetime)
                else _text(f.get("FORECAST_GENERATED_AT")),
                "shap_explanations": shap_list,
            }
            if f
            else None
        ),
        "season_intelligence": (
            {
                "week_index": int(_num(i.get("WEEK_INDEX")) or 0),
                "state": _text(i.get("INTELLIGENCE_STATE")),
                "deviation_state": _text(i.get("DEVIATION_STATE")),
                "deviation_level": _text(i.get("DEVIATION_LEVEL")),
                "deviation_direction": _text(i.get("DEVIATION_DIRECTION")),
                "risk_level": _text(i.get("DEVIATION_LEVEL")),
                "confidence": _text(i.get("DEVIATION_CONFIDENCE")) or _text(i.get("ANALYSIS_EVIDENCE_LEVEL")),
                "season_progression": _text(i.get("SEASON_PROGRESSION")),
                "vegetation_condition": _text(i.get("VEGETATION_CONDITION")),
                "pressure_condition": _text(i.get("PRESSURE_CONDITION")),
                "primary_driver": _text(i.get("PRIMARY_ANALYTICAL_DRIVER")),
                "evidence_level": _text(i.get("ANALYSIS_EVIDENCE_LEVEL")),
                "deviation_onset_week": _num(i.get("DEVIATION_ONSET_WEEK")),
                "deviation_duration_weeks": _num(i.get("DEVIATION_DURATION_WEEKS")),
                "model_version": _text(i.get("MODEL_VERSION")),
            }
            if i
            else None
        ),
    }


# ----------------------------------------------------------------- load


def _apply_field_metadata(
    field: Field, ctx: dict[str, Any] | None, base: dict[str, Any] | None
) -> None:
    src = ctx or {}
    fallback = base or {}

    def pick(*keys):
        for row in (src, fallback):
            for k in keys:
                v = _text(row.get(k))
                if v:
                    return v
        return None

    field.name = pick("FARM_NAME")
    region = pick("COUNTY_STATE")
    field.region = region.replace(" ,", ",") if region else None
    acreage = _num(src.get("ACREAGE")) or _num(fallback.get("ACREAGE"))
    field.acreage = acreage
    field.area_hectares = round(acreage * ACRE_TO_HECTARE, 1) if acreage else None
    field.crop_variety = pick("CROP_VARIETY")
    field.soil_type = pick("SOIL_TYPE")
    field.winter_severity = pick("WINTER_SEVERITY", "WINTER_SEVERITY_INDEX")
    field.planting_date = _date(src.get("PLANTING_DATE")) or _date(fallback.get("PLANTING_DATE"))
    field.harvest_date = _date(src.get("HARVEST_DATE")) or _date(fallback.get("HARVEST_DATE"))
    field.historical_yield_baseline = _num(src.get("HISTORICAL_YIELD_BASELINE")) or _num(
        fallback.get("HISTORICAL_AVG_YIELD_BU_ACRE")
    )


def _intervention_decisions(
    db: Session, rows: list[dict[str, Any]], fields: dict[str, Field]
) -> dict[str, int]:
    """Import approved / rejected agronomist interventions as decision history.

    Pending or unanswered interventions are not decisions yet and are skipped.
    """
    stats = {"decisions_created": 0, "decisions_updated": 0, "interventions_skipped": 0}
    existing = {
        d.external_id: d for d in db.scalars(select(Decision).where(Decision.source == "pipeline"))
    }
    snaps: dict[int, list[RiskSnapshot]] = defaultdict(list)
    for s in db.scalars(
        select(RiskSnapshot).where(RiskSnapshot.field_id.in_([f.id for f in fields.values()]))
    ):
        snaps[s.field_id].append(s)

    for r in rows:
        ext = _text(r.get("ACTION_ID"))
        field = fields.get(_text(r.get("FIELD_ID")) or "")
        approved = (_text(r.get("AGRONOMIST_APPROVED")) or "").upper()
        if not ext or field is None or approved not in ("Y", "N"):
            stats["interventions_skipped"] += 1
            continue
        action_date = _date(r.get("ACTION_DATE"))
        ts = r.get("DECISION_TIMESTAMP")
        if isinstance(ts, datetime):
            decided_at = ts if ts.tzinfo else ts.replace(tzinfo=UTC)
        else:
            decided_at = _to_utc(action_date)
        if decided_at is None:
            stats["interventions_skipped"] += 1
            continue

        # Risk state the decision was taken against: the scorecard week covering the action date.
        snapshot = None
        if action_date:
            covering = [
                s
                for s in snaps.get(field.id, [])
                if s.season_year == action_date.year
                and s.period_start
                and s.period_start <= action_date
            ]
            snapshot = max(covering, key=lambda s: s.week_index, default=None)

        action = _text(r.get("ACTION_TYPE")) or "Intervention"
        outcome = _text(r.get("TREATMENT_OUTCOME"))
        override = _text(r.get("OVERRIDE_VALUE"))
        override = None if override and override.lower() == "no override" else override
        d = existing.get(ext)
        if d is None:
            d = Decision(source="pipeline", external_id=ext)
            db.add(d)
            stats["decisions_created"] += 1
        else:
            stats["decisions_updated"] += 1
        d.field = field
        d.snapshot = snapshot
        d.decision_type = DecisionType.APPROVED if approved == "Y" else DecisionType.REJECTED
        treated = (
            approved == "Y"
            and action.lower() not in ("do nothing",)
            and "investigation" not in action.lower()
        )
        d.status = DecisionStatus.IMPLEMENTED if treated else DecisionStatus.ACTIVE
        d.original_recommendation = action
        d.final_recommendation = action if approved == "Y" else None
        d.reason = _text(r.get("DECISION_REASON")) or "Recorded in the field"
        d.comments = override
        d.action_type = action
        d.trigger_source = _text(r.get("TRIGGER_SOURCE"))
        d.treatment_outcome = outcome
        d.agronomist_ref = _text(r.get("AGRONOMIST_ID"))
        d.action_date = action_date
        d.decided_at = decided_at
        d.created_at = decided_at
        d.updated_at = decided_at
    return stats


def load(db: Session, data: dict[str, list[dict[str, Any]]]) -> dict[str, Any]:
    stats: dict[str, Any] = {}

    # 1. Risk snapshots. Historical seasons are loaded without raising alerts;
    records = []
    skipped_by_reason: dict[str, int] = defaultdict(int)
    for row in data["scorecard"]:
        rec, reason = scorecard_row_result(row)
        if rec is not None:
            records.append(rec)
        else:
            skipped_by_reason[reason or "unknown"] += 1

    stats["scorecard_rows"] = len(data["scorecard"])
    stats["scorecard_rejected"] = len(data["scorecard"]) - len(records)
    stats["scorecard_skipped_by_reason"] = dict(skipped_by_reason)
    if skipped_by_reason:
        logger.info(
            "Scorecard skipped %d rows by reason: %s",
            stats["scorecard_rejected"],
            dict(skipped_by_reason),
        )
    current = {}
    for r in records:
        current[r.field_id] = max(current.get(r.field_id, 0), r.season_year)
    history = [r for r in records if r.season_year < current[r.field_id]]
    latest = [r for r in records if r.season_year == current[r.field_id]]
    ingest_records(db, history, raise_alerts=False, commit=False)
    result = ingest_records(db, latest, raise_alerts=True, commit=False)
    stats["snapshots"] = len(records)
    stats["alerts_raised"] = result.alerts_raised

    # 2. Field metadata, for each field's current season.
    fields = {f.field_code: f for f in db.scalars(select(Field))}
    context = defaultdict(dict)
    for row in data["context"]:
        fid, season = _text(row.get("FIELD_ID")), _num(row.get("SEASON_YEAR"))
        if fid and season:
            context[fid][int(season)] = row
    base = {_text(r.get("FIELD_ID")): r for r in data["fields"]}
    for code, field in fields.items():
        ctx = context.get(code, {})
        _apply_field_metadata(field, ctx.get(field.season_year), base.get(code))
    stats["fields"] = len(fields)

    # 3. Evidence per field-season.
    grouped = {
        k: _by_field(data.get(k, []))
        for k in (
            "pest",
            "ndvi",
            "weather",
            "disease",
            "yield_history",
            "yield_forecast",
            "intelligence",
            "shap_explanations",
        )
    }
    db.flush()
    evidence = {(e.field_id, e.season_year): e for e in db.scalars(select(FieldEvidence))}
    codes = {f.id: f.field_code for f in fields.values()}
    seasons = {
        (field_id, season, codes[field_id])
        for field_id, season in db.execute(
            select(RiskSnapshot.field_id, RiskSnapshot.season_year).distinct()
        )
    }
    now = utcnow()
    for field_id, season, code in seasons:
        row = evidence.get((field_id, season))
        if row is None:
            row = FieldEvidence(field_id=field_id, season_year=season)
            db.add(row)
        row.payload = build_evidence(code, season, grouped)
        row.synced_at = now
    stats["evidence_sets"] = len(seasons)

    # 4. Decision history from field interventions.
    db.flush()
    stats.update(_intervention_decisions(db, data["interventions"], fields))
    return stats


def ensure_configured() -> None:
    if not get_settings().snowflake_configured:
        raise snowflake.SnowflakeUnavailable(
            "Snowflake is not configured (set SNOWFLAKE_ACCOUNT, SNOWFLAKE_USER and SNOWFLAKE_PASSWORD)"
        )


# A "running" run older than this is assumed dead (e.g. the worker restarted mid-sync).
STALE_RUN = timedelta(minutes=20)


def start_run(db: Session, user: User | None = None, trigger: str = "manual") -> SyncRun:
    """Record a new running SyncRun, refusing if another sync is still in progress."""
    last = latest_run(db)
    if last and last.status == "running" and utcnow() - last.started_at < STALE_RUN:
        raise ConflictError("A Snowflake sync is already running", code="sync_running")
    ensure_configured()
    run = SyncRun(
        status="running",
        triggered_by_id=user.id if user else None,
        trigger=trigger,
        started_at=utcnow(),
    )
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def run_sync(db: Session, user: User | None = None, run: SyncRun | None = None) -> SyncRun:
    """Extract from Snowflake and load into the application database, recording a SyncRun."""
    if run is None:
        run = SyncRun(
            status="running",
            triggered_by_id=user.id if user else None,
            trigger="manual" if user else "cli",
            started_at=utcnow(),
        )
        db.add(run)
        db.commit()
    try:
        with snowflake.connect() as conn:
            data = extract(conn)
        stats = load(db, data)
        run.status = "success"
        run.stats = stats
        run.finished_at = utcnow()
        db.commit()
        logger.info("Snowflake sync %s finished: %s", run.id, stats)
    except Exception as exc:
        db.rollback()
        run = db.get(SyncRun, run.id)
        run.status = "failed"
        run.error = str(exc)[:2000]
        run.finished_at = utcnow()
        db.commit()
        logger.exception("Snowflake sync %s failed", run.id)
        raise
    return run


def latest_run(db: Session) -> SyncRun | None:
    return db.scalar(select(SyncRun).order_by(SyncRun.started_at.desc()).limit(1))


def recent_runs(db: Session, limit: int = 20) -> list[SyncRun]:
    return list(db.scalars(select(SyncRun).order_by(SyncRun.started_at.desc()).limit(limit)))


def latest_successful_run(db: Session) -> SyncRun | None:
    return db.scalar(
        select(SyncRun)
        .where(SyncRun.status == "success")
        .order_by(SyncRun.started_at.desc())
        .limit(1)
    )
