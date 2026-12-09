from typing import Literal, Optional

from pydantic import Field

from app.schemas.common import ApiModel


class SettingsOut(ApiModel):
    theme: Literal["light", "dark", "system"]
    notify_high_risk: bool
    notify_review_requests: bool
    notify_decisions: bool
    notify_email_digest: bool
    risk_score_format: Literal["percent", "decimal"]
    show_risk_colors: bool
    dashboard_default_season: Optional[int]
    dashboard_priority_count: int
    compact_tables: bool


class SettingsUpdate(ApiModel):
    theme: Optional[Literal["light", "dark", "system"]] = None
    notify_high_risk: Optional[bool] = None
    notify_review_requests: Optional[bool] = None
    notify_decisions: Optional[bool] = None
    notify_email_digest: Optional[bool] = None
    risk_score_format: Optional[Literal["percent", "decimal"]] = None
    show_risk_colors: Optional[bool] = None
    dashboard_default_season: Optional[int] = Field(None, ge=1990, le=2100)
    dashboard_priority_count: Optional[int] = Field(None, ge=3, le=20)
    compact_tables: Optional[bool] = None
