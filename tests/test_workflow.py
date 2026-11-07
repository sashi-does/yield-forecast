def _field_without_investigation(client, headers):
    fields = client.get("/api/fields?season=2026&status=monitoring&page_size=100", headers=headers).json()["items"]
    return fields[0]["field_code"]


def test_end_to_end_investigation_review_decision(client, manager, agronomist):
    code = _field_without_investigation(client, manager)

    inv = client.post(
        "/api/investigations",
        headers=manager,
        json={"field_code": code, "reason": "Pest pressure reported", "observation": "Aphids on east edge", "priority": "high"},
    )
    assert inv.status_code == 201, inv.text
    inv_id = inv.json()["id"]
    assert client.get(f"/api/fields/{code}", headers=manager).json()["status"] == "under_investigation"

    dup = client.post("/api/investigations", headers=manager, json={"field_code": code, "reason": "again"})
    assert dup.status_code == 409

    entry = client.post(f"/api/investigations/{inv_id}/entries", headers=manager, json={"kind": "note", "content": "Called grower"})
    assert entry.status_code == 201

    no_action = client.post(f"/api/investigations/{inv_id}/submit-review", headers=manager, json={})
    assert no_action.status_code == 422

    upd = client.patch(
        f"/api/investigations/{inv_id}",
        headers=manager,
        json={"findings": "Confirmed above threshold", "recommended_action": "Spray insecticide"},
    )
    assert upd.status_code == 200

    sub = client.post(f"/api/investigations/{inv_id}/submit-review", headers=manager, json={"notes": "please review"})
    assert sub.status_code == 200 and sub.json()["status"] == "sent_for_review"
    review_id = sub.json()["reviews"][-1]["id"]

    # Field managers cannot decide
    forbidden = client.post(
        f"/api/reviews/{review_id}/decision", headers=manager, json={"action": "approve", "comments": "ok by me"}
    )
    assert forbidden.status_code == 403

    bad = client.post(f"/api/reviews/{review_id}/decision", headers=agronomist, json={"action": "modify", "comments": "change it"})
    assert bad.status_code == 422

    decided = client.post(
        f"/api/reviews/{review_id}/decision",
        headers=agronomist,
        json={"action": "modify", "comments": "Spot-treat only", "final_recommendation": "Spot spray east edge"},
    )
    assert decided.status_code == 200, decided.text
    body = decided.json()
    assert body["status"] == "completed"
    assert body["decision"]["decision_type"] == "modified"

    history = client.get(f"/api/decisions?field={code}", headers=manager).json()
    assert history["total"] >= 1
    d = history["items"][0]
    assert d["final_recommendation"] == "Spot spray east edge"

    detail = client.get(f"/api/decisions/{d['id']}", headers=manager).json()
    assert detail["investigation"]["status"] == "closed"
    assert detail["timeline"][-1]["type"] == "decision"

    impl = client.patch(f"/api/decisions/{d['id']}/status", headers=manager, json={"status": "implemented"})
    assert impl.status_code == 200 and impl.json()["status"] == "implemented"
    assert client.get(f"/api/fields/{code}", headers=manager).json()["status"] == "monitoring"


def test_alert_actions(client, manager):
    alerts = client.get("/api/alerts?status=new", headers=manager).json()["items"]
    assert alerts
    a = alerts[0]
    ack = client.patch(f"/api/alerts/{a['id']}/status", headers=manager, json={"status": "acknowledged"})
    assert ack.status_code == 200 and ack.json()["status"] == "acknowledged"
    again = client.patch(f"/api/alerts/{a['id']}/status", headers=manager, json={"status": "acknowledged"})
    assert again.status_code == 422
    res = client.patch(f"/api/alerts/{a['id']}/status", headers=manager, json={"status": "resolved"})
    assert res.json()["status"] == "resolved"


def test_ingestion_is_admin_only_and_accepts_pipeline_columns(client, manager, admin):
    record = {
        "FIELD_ID": "FLD-900",
        "SEASON_YEAR": 2026,
        "WEEK_INDEX": 21,
        "CROP_TYPE": "Corn",
        "PEST_RISK": 0.9,
        "GDD_RISK": 0.5,
        "WEATHER_DISEASE_RISK": None,
        "NDVI_STRESS": 0.7,
        "HISTORICAL_DEVIATION_RISK": 0.8,
        "OVERALL_RISK_SCORE": 0.82,
        "RISK_LEVEL": "high",
        "CONFIDENCE_SCORE": 0.45,
        "DATA_QUALITY_SCORE": 0.7,
    }
    assert client.post("/api/fields/risk-snapshots", headers=manager, json={"records": [record]}).status_code == 403
    r = client.post("/api/fields/risk-snapshots", headers=admin, json={"records": [record]})
    assert r.status_code == 201, r.text
    assert r.json()["fields_created"] == 1 and r.json()["alerts_raised"] >= 3

    f = client.get("/api/fields/FLD-900", headers=admin).json()
    assert f["risk"]["risk_level"] == "HIGH"
    assert "weather_disease" in f["risk"]["missing_signals"]
    assert f["risk"]["primary_driver"] == "pest"


def test_pagination_and_sorting(client, manager):
    p1 = client.get("/api/fields?page=1&page_size=10&sort_by=risk&sort_dir=desc", headers=manager).json()
    p2 = client.get("/api/fields?page=2&page_size=10&sort_by=risk&sort_dir=desc", headers=manager).json()
    assert p1["page_size"] == 10 and p1["pages"] >= 2
    assert p1["items"][-1]["risk"]["overall_risk_score"] >= p2["items"][0]["risk"]["overall_risk_score"]
    assert not {i["field_code"] for i in p1["items"]} & {i["field_code"] for i in p2["items"]}
