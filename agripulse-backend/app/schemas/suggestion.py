"""Suggested review decision: transparent rules + how agronomists decided similar past cases.

Advisory only. The agronomist still chooses the decision and writes the reason.
"""

from datetime import date
from typing import Dict, List, Optional

from app.schemas.common import ApiModel
from app.schemas.workflow import ReviewAction


class ScoutingEvidence(ApiModel):
    pest: Optional[str]
    count: Optional[float]
    unit: Optional[str]
    threshold: Optional[float]
    et_ratio: Optional[float]
    scouted_on: date


class SimilarCases(ApiModel):
    criteria: str
    total: int
    outcomes: Dict[str, int]
    approve_rate: Optional[float]
    decision_ids: List[int]


class ReviewSuggestion(ApiModel):
    action: ReviewAction
    reasons: List[str]
    scouting: Optional[ScoutingEvidence]
    similar: Optional[SimilarCases]
    basis: str
