from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Literal, Optional

from pydantic import Field

from app.schemas.common import ApiModel


class HealthStatus(str, Enum):
    HEALTHY = "HEALTHY"
    MISSING = "MISSING"
    INVALID = "INVALID"
    UNAVAILABLE = "UNAVAILABLE"
    STALE = "STALE"


class IssueSeverity(str, Enum):
    CRITICAL = "CRITICAL"
    WARNING = "WARNING"
    INFO = "INFO"


class HealthIssueCode(str, Enum):
    DATA_MISSING = "DATA_MISSING"
    DATA_INVALID = "DATA_INVALID"
    SOURCE_UNAVAILABLE = "SOURCE_UNAVAILABLE"
    DATA_STALE = "DATA_STALE"
    FIELD_ID_UNMAPPED = "FIELD_ID_UNMAPPED"
    DUPLICATE_RECORD = "DUPLICATE_RECORD"
    INVALID_DATE = "INVALID_DATE"
    INVALID_VALUE_RANGE = "INVALID_VALUE_RANGE"


class HealthIssue(ApiModel):
    code: HealthIssueCode
    message: str
    severity: IssueSeverity = IssueSeverity.WARNING
    field: Optional[str] = None
    impact: str = "May decrease prediction confidence"


class SlaDayPoint(ApiModel):
    date: str
    is_available: bool
    quality_score: float = 1.0


class ConfidenceImpactItem(ApiModel):
    source_key: str
    source_name: str
    impact_pct: float
    reason: str


class SourceHealth(ApiModel):
    source_key: str
    source_name: str
    status: HealthStatus
    last_updated: Optional[datetime] = None
    record_count: int = 0
    freshness_days: Optional[int] = None
    issues: List[HealthIssue] = []
    confidence_impact: Optional[float] = Field(
        default=None, description="Estimated confidence penalty (0..1) attributed to this source"
    )
    requires_review: bool = False
    remediation_advice: Optional[str] = Field(
        default=None, description="Actionable root-cause remediation guidance for agronomists"
    )
    sla_timeline: List[SlaDayPoint] = Field(
        default=[], description="30-day historical availability and telemetry uptime SLA sequence"
    )


class FieldDataHealthOut(ApiModel):
    """Field data health evaluation across all connected sources for a season."""

    field_code: str
    season_year: int
    overall_status: HealthStatus
    overall_quality_score: float = Field(
        ge=0, le=1, description="Calculated data completeness & quality score (0..1)"
    )
    confidence_degraded: bool = False
    missing_data_count: int = 0
    invalid_data_count: int = 0
    stale_data_count: int = 0
    evaluated_at: datetime
    sources: List[SourceHealth] = []
    global_issues: List[HealthIssue] = []
    rule_notice: str = "Business Rule: Missing data must NOT be interpreted as low risk. Missing evidence degrades confidence."
    confidence_impact_breakdown: List[ConfidenceImpactItem] = Field(
        default=[], description="Explicit factor-by-factor breakdown of confidence penalties"
    )
    base_confidence: float = 0.95
    adjusted_confidence: float = 0.95
    is_sync_recommended: bool = False

