"""Suggested review decision: rules, scouting lookup, similar cases and the API."""

from datetime import date

from app.models import RiskSnapshot
from app.models.enums import RiskLevel
from app.schemas.suggestion import ScoutingEvidence
from app.services.review_suggestion import latest_scouting, rule_suggestion


def snap(**over):
    values = dict(
        overall_risk_score=0.6,
        risk_level=RiskLevel.HIGH,
        confidence_score=0.8,
        insufficient_data=False,
        dominant_driver="pest",
        pest_risk=0.8,
        gdd_risk=0.3,
        weather_disease_risk=0.2,
        ndvi_stress=0.1,
        historical_deviation_risk=0.4,
        pest_missing=False,
        gdd_missing=False,
        weather_disease_missing=False,
        ndvi_missing=False,
        historical_deviation_missing=False,
    )
    values.update(over)
    return RiskSnapshot(**values)


def scouting(et):
    return ScoutingEvidence(
        pest="Soybean Aphid", count=296.7, unit="aphids per plant", threshold=250.0, et_ratio=et, scouted_on=date(2026, 7, 13)
    )


def test_threshold_drives_approve_or_reject():
    action, reasons = rule_suggestion(snap(), scouting(1.19))
    assert action == "approve" and "1.19× the economic threshold" in reasons[0]
    action, reasons = rule_suggestion(snap(), scouting(0.6))
    assert action == "reject" and "Below the economic threshold" in reasons[1]


def test_data_quality_gate_comes_first():
    action, reasons = rule_suggestion(snap(confidence_score=0.4), scouting(2.0))
    assert action == "request_investigation" and "confidence is 40%" in reasons[0]
    action, reasons = rule_suggestion(snap(insufficient_data=True), scouting(2.0))
    assert action == "request_investigation" and "insufficient data" in reasons[0]
    action, reasons = rule_suggestion(snap(gdd_risk=None, ndvi_stress=None), scouting(2.0))
    assert action == "request_investigation" and "2 signals are missing" in reasons[0]


def test_without_scouting():
    assert rule_suggestion(snap(), None)[0] == "request_investigation"  # pest-driven, nothing to confirm it
    low = snap(risk_level=RiskLevel.LOW, dominant_driver="gdd", pest_risk=0.1, gdd_risk=0.3)
    assert rule_suggestion(low, None)[0] == "reject"
    assert rule_suggestion(None, None)[0] == "request_investigation"


def test_latest_scouting_uses_recent_rows_with_a_threshold():
    payload = {
        "pest_observations": [
            {"date": "2026-07-27", "pest": "Aphid", "count": 300, "threshold": 250, "et_ratio": 1.2},
            {"date": "2026-07-13", "pest": "Aphid", "count": 120, "threshold": 250, "et_ratio": 0.48},
            {"date": "2026-07-20", "pest": "Beetle", "count": 3, "threshold": None, "et_ratio": None},
            {"date": "2026-05-01", "pest": "Aphid", "count": 900, "threshold": 250, "et_ratio": 3.6},
        ]
    }
    s = latest_scouting(payload, date(2026, 7, 25))
    assert s.scouted_on == date(2026, 7, 13) and s.et_ratio == 0.48  # 27 Jul is after the date, 20 Jul has no threshold
    assert latest_scouting(payload, date(2026, 9, 30)) is None  # nothing in the last 28 days
    assert latest_scouting(payload, None) is None


def test_suggestion_endpoint_and_recorded_on_decision(client, manager, agronomist):
    fields = client.get("/api/fields?season=2026&status=monitoring&page_size=100", headers=manager).json()["items"]
    code = fields[-1]["field_code"]
    inv = client.post(
        "/api/investigations", headers=manager, json={"field_code": code, "reason": "Check suggestion", "priority": "medium"}
    ).json()
    client.patch(f"/api/investigations/{inv['id']}", headers=manager, json={"recommended_action": "Scout again"})
    review_id = client.post(f"/api/investigations/{inv['id']}/submit-review", headers=manager, json={}).json()["reviews"][-1]["id"]

    sug = client.get(f"/api/reviews/{review_id}/suggestion", headers=agronomist)
    assert sug.status_code == 200, sug.text
    body = sug.json()
    assert body["action"] in ("approve", "reject", "request_investigation") and body["reasons"]
    assert body["basis"] == "rules-v1"

    done = client.post(
        f"/api/reviews/{review_id}/decision", headers=agronomist, json={"action": "reject", "comments": "Not needed now"}
    ).json()
    assert done["decision"]["suggested_action"] == body["action"]
    # A completed review returns the suggestion that was shown when deciding.
    assert client.get(f"/api/reviews/{review_id}/suggestion", headers=manager).json()["action"] == body["action"]
    assert client.get("/api/reviews/999999/suggestion", headers=manager).status_code == 404
