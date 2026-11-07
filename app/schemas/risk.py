from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import AliasChoices, Field, field_validator, model_validator

from app.models.enums import FieldStatus, RiskLevel
from app.schemas.common import ApiModel

SignalKey = Literal["pest", "gdd", "weather_disease", "ndvi", "historical_deviation"]
Trend = Literal["up", "down", "flat", "unknown"]


class SignalReading(ApiModel):
    key: SignalKey
    label: str
    value: Optional[float]
    previous_value: Optional[float] = None
    delta: Optional[float] = None
    trend: Trend = "unknown"
    contribution: Optional[float] = Field(
        default=None, description="Share of the summed signal values (0..1), for display only"
    )
    missing: bool
    quality_flag: Optional[str] = None


class RiskDriverOut(ApiModel):
    key: SignalKey
    label: str
    score: float
    weight: float
    weighted_score: float
    rank: int


class RiskSummary(ApiModel):
    snapshot_id: int
    week_index: int
    overall_risk_score: float
    risk_level: RiskLevel
    confidence_score: float
    risk_delta: Optional[float] = None
    primary_driver: Optional[SignalKey] = None
    primary_driver_label: Optional[str] = None
    missing_signals: List[SignalKey] = []
    data_quality_score: Optional[float] = None
    insufficient_data: bool = False
    is_provisional: Optional[bool] = None
    observed_at: datetime
    top_drivers: List[RiskDriverOut] = []


class RiskSnapshotOut(ApiModel):
    id: int
    field_code: str
    season_year: int
    week_index: int
    crop_type: str
    pest_risk: Optional[float]
    gdd_risk: Optional[float]
    weather_disease_risk: Optional[float]
    ndvi_stress: Optional[float]
    historical_deviation_risk: Optional[float]
    overall_risk_score: float
    risk_level: RiskLevel
    confidence_score: float
    missing_signals: List[SignalKey]
    data_quality_score: Optional[float]
    data_quality_flags: Dict[str, str]
    observed_at: datetime
    ingested_at: datetime
    assessment_id: Optional[str] = None
    risk_lower_bound: Optional[float] = None
    risk_upper_bound: Optional[float] = None
    confidence_level: Optional[str] = None
    is_provisional: Optional[bool] = None
    insufficient_data: bool = False
    conflicting_signals: Optional[bool] = None
    dominant_pest: Optional[str] = None
    dominant_disease: Optional[str] = None
    dominant_driver: Optional[str] = None
    top_drivers: List[RiskDriverOut] = []
    gdd_direction: Optional[str] = None
    model_version: Optional[str] = None
    period_start: Optional[date] = None
    period_end: Optional[date] = None


class HistoryPoint(ApiModel):
    week_index: int
    overall_risk_score: float
    confidence_score: float
    risk_level: RiskLevel
    pest_risk: Optional[float]
    gdd_risk: Optional[float]
    weather_disease_risk: Optional[float]
    ndvi_stress: Optional[float]
    historical_deviation_risk: Optional[float]
    observed_at: datetime


class FieldListItem(ApiModel):
    id: int
    field_code: str
    name: Optional[str]
    region: Optional[str]
    area_hectares: Optional[float]
    acreage: Optional[float] = None
    crop_type: str
    season_year: int
    status: FieldStatus
    risk: Optional[RiskSummary]
    updated_at: datetime


class FieldPriorityItem(FieldListItem):
    recommended_action: Optional[str]


class FieldObservation(ApiModel):
    id: int
    investigation_id: int
    content: str
    author_name: Optional[str]
    created_at: datetime


class FieldCounts(ApiModel):
    open_alerts: int
    open_investigations: int
    pending_reviews: int
    decisions: int


class FieldProfile(ApiModel):
    crop_variety: Optional[str] = None
    soil_type: Optional[str] = None
    planting_date: Optional[date] = None
    harvest_date: Optional[date] = None
    winter_severity: Optional[str] = None
    historical_yield_baseline: Optional[float] = None
    seasons: List[int] = []


class FieldDetail(FieldListItem):
    profile: FieldProfile
    snapshot: Optional[RiskSnapshotOut]
    signals: List[SignalReading]
    history: List[HistoryPoint]
    observations: List[FieldObservation]
    counts: FieldCounts
    recommended_action: Optional[str]
    active_investigation_id: Optional[int]


class FieldFilterOptions(ApiModel):
    crops: List[str]
    seasons: List[int]
    regions: List[str]


class TimelineEvent(ApiModel):
    id: str
    type: Literal["risk_change", "alert", "investigation", "entry", "review", "decision"]
    title: str
    description: Optional[str] = None
    timestamp: datetime
    risk_level: Optional[RiskLevel] = None
    actor: Optional[str] = None
    ref_id: Optional[int] = None


class ShapImpact(ApiModel):
    feature: str
    impact: float


class YieldForecastOut(ApiModel):
    week_index: int
    forecast: Optional[float] = None
    predicted_yield: Optional[float] = None
    unit: str = "bu/acre"
    lower: Optional[float] = None
    upper: Optional[float] = None
    confidence: Optional[float] = None
    status: Optional[str] = None
    model: Optional[str] = None
    model_version: Optional[str] = None
    data_completeness: Optional[float] = None
    generated_at: Optional[str] = None
    shap_explanations: List[ShapImpact] = []


class SeasonIntelligenceOut(ApiModel):
    week_index: int
    state: Optional[str] = None
    deviation_state: Optional[str] = None
    deviation_level: Optional[str] = None
    deviation_direction: Optional[str] = None
    risk_level: Optional[str] = None
    confidence: Optional[str] = None
    season_progression: Optional[str] = None
    vegetation_condition: Optional[str] = None
    pressure_condition: Optional[str] = None
    primary_driver: Optional[str] = None
    evidence_level: Optional[str] = None
    deviation_onset_week: Optional[float] = None
    deviation_duration_weeks: Optional[float] = None
    model_version: Optional[str] = None


class FieldEvidenceOut(ApiModel):
    """Pipeline evidence for one field-season, as synced from Snowflake."""

    field_code: str
    season_year: int
    synced_at: Optional[datetime] = None
    pest_observations: List[Dict[str, Any]] = []
    ndvi_readings: List[Dict[str, Any]] = []
    weather: List[Dict[str, Any]] = []
    disease_assessments: List[Dict[str, Any]] = []
    yield_history: List[Dict[str, Any]] = []
    yield_forecast: Optional[YieldForecastOut] = None
    season_intelligence: Optional[SeasonIntelligenceOut] = None


# ---------------------------------------------------------------------------
# Pipeline ingestion. Accepts the pipeline's native UPPER_SNAKE column names
# (FIELD_ID, OVERALL_RISK_SCORE, ...) as well as snake_case.
# ---------------------------------------------------------------------------

def _alias(name: str) -> AliasChoices:
    return AliasChoices(name.upper(), name)


class RiskRecordIn(ApiModel):
    field_id: str = Field(validation_alias=_alias("field_id"), min_length=1, max_length=32)
    season_year: int = Field(validation_alias=_alias("season_year"), ge=1990, le=2100)
    week_index: int = Field(validation_alias=_alias("week_index"), ge=0, le=60)
    crop_type: str = Field(validation_alias=_alias("crop_type"), min_length=1, max_length=64)
    pest_risk: Optional[float] = Field(None, validation_alias=_alias("pest_risk"), ge=0, le=1)
    gdd_risk: Optional[float] = Field(None, validation_alias=_alias("gdd_risk"), ge=0, le=1)
    weather_disease_risk: Optional[float] = Field(
        None, validation_alias=_alias("weather_disease_risk"), ge=0, le=1
    )
    ndvi_stress: Optional[float] = Field(None, validation_alias=_alias("ndvi_stress"), ge=0, le=1)
    historical_deviation_risk: Optional[float] = Field(
        None, validation_alias=_alias("historical_deviation_risk"), ge=0, le=1
    )
    overall_risk_score: float = Field(validation_alias=_alias("overall_risk_score"), ge=0, le=1)
    risk_level: RiskLevel = Field(validation_alias=_alias("risk_level"))
    confidence_score: float = Field(validation_alias=_alias("confidence_score"), ge=0, le=1)
    missing_signals: Optional[List[SignalKey]] = Field(None, validation_alias=_alias("missing_signals"))
    data_quality_score: Optional[float] = Field(None, validation_alias=_alias("data_quality_score"), ge=0, le=1)
    data_quality_flags: Dict[str, str] = Field(default_factory=dict, validation_alias=_alias("data_quality_flags"))
    observed_at: Optional[datetime] = Field(None, validation_alias=_alias("observed_at"))
    # Optional field metadata for first-time ingestion
    field_name: Optional[str] = Field(None, validation_alias=_alias("field_name"))
    region: Optional[str] = Field(None, validation_alias=_alias("region"))
    area_hectares: Optional[float] = Field(None, validation_alias=_alias("area_hectares"), ge=0)
    # Optional scorecard context (FIELD_RISK_CONFIDENCE_SCORECARD_PB)
    assessment_id: Optional[str] = Field(None, validation_alias=_alias("assessment_id"), max_length=64)
    risk_lower_bound: Optional[float] = Field(None, validation_alias=_alias("risk_lower_bound"), ge=0, le=1)
    risk_upper_bound: Optional[float] = Field(None, validation_alias=_alias("risk_upper_bound"), ge=0, le=1)
    confidence_level: Optional[str] = Field(None, validation_alias=_alias("confidence_level"), max_length=16)
    dominant_driver: Optional[SignalKey] = Field(None, validation_alias=_alias("dominant_driver"))
    is_provisional: Optional[bool] = Field(None, validation_alias=_alias("is_provisional"))
    insufficient_data: bool = Field(False, validation_alias=_alias("insufficient_data"))
    conflicting_signals: Optional[bool] = Field(None, validation_alias=_alias("conflicting_signals"))
    dominant_pest: Optional[str] = Field(None, validation_alias=_alias("dominant_pest"), max_length=120)
    dominant_disease: Optional[str] = Field(None, validation_alias=_alias("dominant_disease"), max_length=120)
    gdd_direction: Optional[str] = Field(None, validation_alias=_alias("gdd_direction"), max_length=16)
    model_version: Optional[str] = Field(None, validation_alias=_alias("model_version"), max_length=64)
    period_start: Optional[date] = Field(None, validation_alias=_alias("period_start"))
    period_end: Optional[date] = Field(None, validation_alias=_alias("period_end"))

    @model_validator(mode="before")
    @classmethod
    def _normalise_level(cls, data):
        if isinstance(data, dict):
            for key in ("RISK_LEVEL", "risk_level"):
                if isinstance(data.get(key), str):
                    data[key] = data[key].upper()
        return data

    @field_validator("risk_level", mode="after")
    @classmethod
    def _to_enum(cls, v):
        return RiskLevel(v) if not isinstance(v, RiskLevel) else v


class IngestRequest(ApiModel):
    records: List[RiskRecordIn] = Field(min_length=1, max_length=5000)


class IngestResult(ApiModel):
    received: int
    snapshots_created: int
    snapshots_updated: int
    fields_created: int
    alerts_raised: int
