from datetime import datetime
from typing import List, Literal, Optional

from app.models.enums import RiskLevel
from app.schemas.common import ApiModel
from app.schemas.risk import FieldListItem, FieldPriorityItem, SignalKey
from app.schemas.workflow import AlertOut


class DashboardSummary(ApiModel):
    total_fields: int
    high_risk: int
    medium_risk: int
    low_risk: int
    unscored: int
    pending_reviews: int
    open_alerts: int
    avg_confidence: Optional[float]
    avg_risk: Optional[float]


class DistributionItem(ApiModel):
    risk_level: RiskLevel
    count: int


class TrendPoint(ApiModel):
    week_index: int
    avg_risk: float
    avg_confidence: float
    high: int
    medium: int
    low: int


class DataHealthItem(ApiModel):
    key: SignalKey
    label: str
    availability: float
    status: Literal["connected", "degraded", "offline"]


class DashboardOut(ApiModel):
    season_year: Optional[int]
    latest_week: Optional[int]
    last_updated: Optional[datetime]
    summary: DashboardSummary
    distribution: List[DistributionItem]
    trend: List[TrendPoint]
    priority_fields: List[FieldPriorityItem]
    attention_fields: List[FieldListItem]
    recently_updated: List[FieldListItem]
    low_confidence_fields: List[FieldListItem]
    recent_alerts: List[AlertOut]
    data_health: List[DataHealthItem]


class NavCounts(ApiModel):
    new_alerts: int
    open_alerts: int
    pending_reviews: int
    open_investigations: int
