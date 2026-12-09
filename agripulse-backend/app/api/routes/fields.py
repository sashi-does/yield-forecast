from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.db.session import get_db
from app.models import User
from app.models.enums import FieldStatus, RiskLevel
from app.schemas.common import Page, SortDir
from app.schemas.data_health import FieldDataHealthOut
from app.schemas.decision_output import DecisionOutput
from app.schemas.risk import (
    FieldDetail,
    FieldEvidenceOut,
    FieldFilterOptions,
    FieldListItem,
    IngestRequest,
    IngestResult,
    SeasonIntelligenceOut,
    TimelineEvent,
    YieldForecastOut,
)
from app.services import data_health_service, decision_engine, field_service, ingestion

router = APIRouter(prefix="/fields", tags=["fields"])

FieldSort = Literal[
    "field_code", "crop_type", "season_year", "status", "region", "acreage", "risk", "confidence", "updated"
]


@router.get("", response_model=Page[FieldListItem])
def list_fields(
    search: Optional[str] = Query(None, max_length=100),
    crop: Optional[str] = None,
    season: Optional[int] = None,
    risk_level: Optional[RiskLevel] = None,
    confidence: Optional[Literal["high", "medium", "low"]] = None,
    status: Optional[FieldStatus] = None,
    region: Optional[str] = Query(None, max_length=120),
    sort_by: FieldSort = "risk",
    sort_dir: SortDir = "desc",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return field_service.list_fields(
        db,
        page,
        page_size,
        sort_by,
        sort_dir,
        search=search,
        crop=crop,
        season=season,
        risk_level=risk_level,
        confidence=confidence,
        status=status,
        region=region,
    )


@router.get("/filters", response_model=FieldFilterOptions)
def filter_options(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return field_service.filter_options(db)


@router.post("/risk-snapshots", response_model=IngestResult, status_code=201)
def ingest_risk_snapshots(data: IngestRequest, _: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Ingest field-level outputs from the risk pipeline (accepts FIELD_ID / OVERALL_RISK_SCORE ... keys)."""
    return ingestion.ingest_records(db, data.records)


@router.get("/{field_code}", response_model=FieldDetail)
def get_field(
    field_code: str,
    season: Optional[int] = Query(None, ge=1990, le=2100, description="Show this season (default: current)"),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return field_service.field_detail(db, field_code, season)


@router.get("/{field_code}/evidence", response_model=FieldEvidenceOut)
def get_evidence(
    field_code: str,
    season: Optional[int] = Query(None, ge=1990, le=2100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Scouting, NDVI, weather, disease, yield and season-intelligence evidence from Snowflake."""
    return field_service.field_evidence(db, field_code, season)


@router.get("/{field_code}/yield-forecast", response_model=Optional[YieldForecastOut])
def get_yield_forecast(
    field_code: str,
    season: Optional[int] = Query(None, ge=1990, le=2100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Field ML Yield Forecast with SHAP explanations."""
    evidence = field_service.field_evidence(db, field_code, season)
    return evidence.yield_forecast


@router.get("/{field_code}/season-intelligence", response_model=Optional[SeasonIntelligenceOut])
def get_season_intelligence(
    field_code: str,
    season: Optional[int] = Query(None, ge=1990, le=2100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Field Season Intelligence analytical state."""
    evidence = field_service.field_evidence(db, field_code, season)
    return evidence.season_intelligence


@router.get("/{field_code}/timeline", response_model=List[TimelineEvent])
def get_timeline(
    field_code: str,
    limit: int = Query(60, ge=1, le=200),
    season: Optional[int] = Query(None, ge=1990, le=2100),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return field_service.field_timeline(db, field_code, limit, season)


@router.get("/{field_code}/decision-output", response_model=DecisionOutput)
def get_decision_output(
    field_code: str,
    snapshot_id: Optional[int] = Query(None, description="Pin to a specific snapshot (must belong to this field)."),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return the Decision Engine output for a field's snapshot.

    When *snapshot_id* is provided the engine uses that specific snapshot (it
    must belong to this field, otherwise 404 is returned).  The previous
    snapshot is the one that immediately precedes it by week_index within the
    same season.

    When *snapshot_id* is omitted the engine defaults to the field's latest
    snapshot (original behaviour).

    Risk score, risk level, confidence, primary driver, and missing signals are
    passed through unchanged from the Risk Intelligence pipeline.  The Decision
    Engine adds review_required, review_reasons, priority, recommended_action,
    and action_reason.
    """
    return decision_engine.build_decision_output(db, field_code, snapshot_id=snapshot_id)


@router.get("/{field_code}/data-health", response_model=FieldDataHealthOut)
def get_data_health(
    field_code: str,
    season: Optional[int] = Query(None, ge=1990, le=2100, description="Season year to evaluate"),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Evaluate data completeness, freshness, and quality across 5 health states
    (HEALTHY, MISSING, INVALID, UNAVAILABLE, STALE).

    Enforces Business Rule: Missing data must NOT be interpreted as low risk;
    missing evidence reduces confidence score and raises diagnostic review flags.
    """
    return data_health_service.evaluate_field_data_health(db, field_code, season)


@router.post("/{field_code}/data-health/re-evaluate", response_model=FieldDataHealthOut)
def re_evaluate_data_health(
    field_code: str,
    season: Optional[int] = Query(None, ge=1990, le=2100, description="Season year to re-evaluate"),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Trigger an on-demand telemetry validation, re-assessing freshness and confidence degradation across all streams."""
    return data_health_service.evaluate_field_data_health(db, field_code, season)


