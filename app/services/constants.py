"""Display/operational thresholds. These are *not* risk formulas — the risk and
confidence values come from the pipeline; these only bucket them for filters,
alerts and UI grouping."""

from typing import List, NamedTuple, Optional


class SignalDef(NamedTuple):
    key: str
    label: str
    value_attr: str
    missing_attr: str


SIGNALS: List[SignalDef] = [
    SignalDef("pest", "Pest", "pest_risk", "pest_missing"),
    SignalDef("gdd", "GDD", "gdd_risk", "gdd_missing"),
    SignalDef("weather_disease", "Weather / Disease", "weather_disease_risk", "weather_disease_missing"),
    SignalDef("ndvi", "NDVI Stress", "ndvi_stress", "ndvi_missing"),
    SignalDef("historical_deviation", "Historical Deviation", "historical_deviation_risk", "historical_deviation_missing"),
]
SIGNAL_BY_KEY = {s.key: s for s in SIGNALS}

# Signal weights from the pipeline (notebook cell 6 / model risk-confidence-v1.0)
SIGNAL_WEIGHTS: dict[str, float] = {
    "pest": 0.30,
    "gdd": 0.25,
    "weather_disease": 0.20,
    "ndvi": 0.15,
    "historical_deviation": 0.10,
}

# Same bands as the pipeline's CONFIDENCE_LEVEL (HIGH >= 75, MEDIUM >= 50, LOW < 50).
CONFIDENCE_HIGH = 0.75
CONFIDENCE_LOW = 0.5
TREND_EPSILON = 0.03


def confidence_bucket(value: Optional[float]) -> Optional[str]:
    if value is None:
        return None
    if value >= CONFIDENCE_HIGH:
        return "high"
    if value >= CONFIDENCE_LOW:
        return "medium"
    return "low"
