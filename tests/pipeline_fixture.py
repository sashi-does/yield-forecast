"""Deterministic pipeline records for the test-suite (test data only — the
application itself reads pipeline outputs from Snowflake)."""

from datetime import UTC, datetime, timedelta

SEASON = 2026
WEEKS = 8
FIELD_COUNT = 24
SIGNALS = [
    "PEST_RISK",
    "GDD_RISK",
    "WEATHER_DISEASE_RISK",
    "NDVI_STRESS",
    "HISTORICAL_DEVIATION_RISK",
]
OFFSETS = [0.08, -0.05, 0.03, -0.02, 0.0]


def _clamp(v: float) -> float:
    return round(min(max(v, 0.0), 1.0), 4)


def _level(score: float) -> str:
    return "HIGH" if score >= 0.5 else "MEDIUM" if score >= 0.25 else "LOW"


def records(
    season: int = SEASON, weeks: int = WEEKS, count: int = FIELD_COUNT, prefix: str = "TST"
):
    start = datetime(season, 5, 4, 12, tzinfo=UTC)
    out = []
    for i in range(count):
        base = 0.12 + (i % 6) * 0.1
        slope = ((i % 4) - 1) * 0.025
        confidence = 0.92 - (i % 5) * 0.12
        crop = "Corn" if i % 2 else "Soybean"
        for w in range(weeks):
            overall = _clamp(base + slope * w)
            rec = {
                "FIELD_ID": f"{prefix}{i + 1:03d}",
                "SEASON_YEAR": season,
                "WEEK_INDEX": w,
                "CROP_TYPE": crop,
                "OVERALL_RISK_SCORE": overall,
                "RISK_LEVEL": _level(overall),
                "CONFIDENCE_SCORE": _clamp(confidence),
                "DATA_QUALITY_SCORE": _clamp(confidence + 0.05),
                "OBSERVED_AT": (start + timedelta(weeks=w)).isoformat(),
                "REGION": ["Story County, IA", "Fulton County, OH", "McLean County, IL"][i % 3],
                "FIELD_NAME": f"Test Farm {i % 4 + 1}",
            }
            for name, off in zip(SIGNALS, OFFSETS, strict=False):
                rec[name] = _clamp(overall + off)
            if i % 7 == 0:
                rec["NDVI_STRESS"] = None
                rec["GDD_RISK"] = None
            out.append(rec)
    return out
