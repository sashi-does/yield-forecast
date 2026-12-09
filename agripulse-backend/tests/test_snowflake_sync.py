"""Snowflake sync: transform of scorecard rows, the load step (with an in-memory
extract, no network), and the sync / evidence / decision-history endpoints."""

from datetime import date, datetime, timedelta

from app.db.base import utcnow
from app.models import SyncRun
from app.models.enums import Priority, RiskLevel
from app.services import snowflake_sync as S


def scorecard_row(field="SFX001", season=2026, week=3, **over):
    row = {
        "ASSESSMENT_ID": f"{field}_{season}_W{week:02d}",
        "FIELD_ID": field,
        "SEASON_YEAR": season,
        "CROP_TYPE": "SOYBEAN",
        "WEEK_INDEX": week,
        "PERIOD_START_DATE": date(season, 5, 4) + timedelta(weeks=week),
        "PERIOD_END_DATE": date(season, 5, 10) + timedelta(weeks=week),
        "PEST_RISK_SCORE": 62.5,
        "GDD_RISK_SCORE": 40.0,
        "WEATHER_DISEASE_RISK_SCORE": 20.0,
        "NDVI_STRESS_SCORE": None,
        "HISTORICAL_DEVIATION_RISK_SCORE": 10.0,
        "PEST_STATUS": "OK",
        "GDD_STATUS": "OK",
        "WEATHER_DISEASE_STATUS": "PARTIAL_NO_DISEASE",
        "NDVI_STATUS": "MISSING",
        "HISTORICAL_STATUS": "OK",
        "OVERALL_RISK_SCORE": 55.0,
        "OVERALL_RISK_LOWER_BOUND": 50.0,
        "OVERALL_RISK_UPPER_BOUND": 60.0,
        "RISK_LEVEL": "HIGH",
        "IS_PROVISIONAL": False,
        "AVAILABLE_WEIGHT_PCT": 80.0,
        "DOMINANT_RISK_DRIVER": "PEST",
        "CONFLICTING_SIGNALS_FLAG": True,
        "CONFIDENCE_SCORE": 72.0,
        "CONFIDENCE_LEVEL": "MEDIUM",
        "DOMINANT_PEST": "Soybean Aphid",
        "DOMINANT_DISEASE": None,
        "GDD_DIRECTION": "AHEAD",
        "MODEL_VERSION": "risk-confidence-v1.0",
    }
    row.update(over)
    return row


def test_scorecard_row_is_scaled_and_mapped():
    rec = S.scorecard_to_record(scorecard_row())
    assert rec.overall_risk_score == 0.55 and rec.confidence_score == 0.72
    assert rec.risk_level == RiskLevel.HIGH
    assert rec.pest_risk == 0.625 and rec.ndvi_stress is None
    assert rec.missing_signals == ["ndvi"]
    assert rec.data_quality_flags == {"weather_disease": "partial_no_disease"}
    assert rec.dominant_driver == "pest" and rec.crop_type == "Soybean"
    assert rec.risk_lower_bound == 0.5 and rec.risk_upper_bound == 0.6


def test_moderate_and_insufficient_levels():
    assert (
        S.scorecard_to_record(
            scorecard_row(RISK_LEVEL="MODERATE", OVERALL_RISK_SCORE=30)
        ).risk_level
        == RiskLevel.MEDIUM
    )
    rec = S.scorecard_to_record(
        scorecard_row(RISK_LEVEL="INSUFFICIENT_DATA", OVERALL_RISK_SCORE=12)
    )
    assert rec.insufficient_data and rec.risk_level == RiskLevel.LOW
    assert rec.data_quality_flags["overall"] == "insufficient_data"
    assert S.scorecard_to_record(scorecard_row(FIELD_ID=None)) is None


def _extract():
    return {
        "scorecard": [
            scorecard_row(
                week=w, OVERALL_RISK_SCORE=30 + w * 5, RISK_LEVEL="MODERATE" if w < 4 else "HIGH"
            )
            for w in range(6)
        ]
        + [
            scorecard_row(season=2025, week=w, RISK_LEVEL="LOW", OVERALL_RISK_SCORE=10)
            for w in range(3)
        ],
        "context": [
            {
                "FIELD_ID": "SFX001",
                "SEASON_YEAR": 2026,
                "FARM_NAME": "Stafford  Farms",
                "COUNTY_STATE": "Champaign County, IL",
                "ACREAGE": 103.0,
                "CROP_VARIETY": "Soybean, MG 3.2",
                "SOIL_TYPE": "Sandy Loam",
                "PLANTING_DATE": date(2026, 5, 10),
                "HARVEST_DATE": date(2026, 9, 27),
                "WINTER_SEVERITY": "Mild",
                "HISTORICAL_YIELD_BASELINE": None,
            },
        ],
        "fields": [
            {"FIELD_ID": "SFX001", "HISTORICAL_AVG_YIELD_BU_ACRE": "60.2", "SOIL_TYPE": "N/A"}
        ],
        "interventions": [
            {
                "ACTION_ID": "ACTX1",
                "FIELD_ID": "SFX001",
                "ACTION_DATE": date(2026, 5, 27),
                "TRIGGER_SOURCE": "Scouting",
                "ACTION_TYPE": "Insecticide Application",
                "AGRONOMIST_APPROVED": "Y",
                "TREATMENT_OUTCOME": "Pest counts dropped below threshold at next scouting visit",
                "DECISION_REASON": "Pest count at or above economic threshold during scouting",
                "DECISION_TIMESTAMP": datetime(2026, 5, 27, 12, 26),
                "AGRONOMIST_ID": "AGR-03",
                "OVERRIDE_VALUE": "No Override",
            },
            {
                "ACTION_ID": "ACTX2",
                "FIELD_ID": "SFX001",
                "ACTION_DATE": date(2026, 5, 28),
                "TRIGGER_SOURCE": "NDVI",
                "ACTION_TYPE": "Field Investigation (Cause Unconfirmed)",
                "AGRONOMIST_APPROVED": "Pending",
                "DECISION_TIMESTAMP": datetime(2026, 5, 28, 8, 0),
                "AGRONOMIST_ID": "AGR-01",
            },
        ],
        "pest": [
            {
                "FIELD_ID": "SFX001",
                "SEASON_YEAR": "2026",
                "SCOUT_DATE": "2026-05-20",
                "PEST_TYPE": "Soybean Aphid",
                "COUNT_PER_UNIT": "120",
                "ECONOMIC_THRESHOLD": "250",
                "THRESHOLD_EXCEEDED": "N",
                "PEST_GROWTH_RATE": "N/A",
            }
        ],
        "ndvi": [
            {
                "FIELD_ID": "SFX001",
                "SEASON_YEAR": "2026",
                "IMAGE_DATE": "2026-05-18",
                "NDVI_VALUE": "0.61",
                "STRESS_FLAG": "N",
            }
        ],
        "weather": [
            {
                "FIELD_ID": "SFX001",
                "SEASON_YEAR": "2026",
                "WEEK_START_DATE": "2026-05-18",
                "TOTAL_RAINFALL_IN": "0.9",
            }
        ],
        "disease": [],
        "yield_history": [
            {
                "FIELD_ID": "SFX001",
                "SEASON_YEAR": "2025",
                "ACTUAL_YIELD_BU_ACRE": "58",
                "YIELD_UNIT": "bu/acre",
            }
        ],
        "yield_forecast": [],
        "intelligence": [],
    }


def test_load_builds_fields_snapshots_evidence_and_decisions(db, client, manager):
    stats = S.load(db, _extract())
    db.commit()
    assert stats["snapshots"] == 9 and stats["scorecard_rejected"] == 0
    assert stats["decisions_created"] == 1 and stats["interventions_skipped"] == 1

    f = client.get("/api/fields/SFX001", headers=manager).json()
    assert f["name"] == "Stafford Farms" and f["region"] == "Champaign County, IL"
    assert f["acreage"] == 103.0 and f["season_year"] == 2026
    assert f["profile"]["historical_yield_baseline"] == 60.2
    assert f["profile"]["seasons"] == [2026, 2025]
    assert f["risk"]["week_index"] == 5 and f["risk"]["primary_driver"] == "pest"
    assert f["snapshot"]["dominant_pest"] == "Soybean Aphid"

    ev = client.get("/api/fields/SFX001/evidence", headers=manager).json()
    assert ev["season_year"] == 2026
    assert (
        ev["pest_observations"][0]["count"] == 120.0
        and ev["pest_observations"][0]["growth_rate"] is None
    )
    assert ev["ndvi_readings"][0]["ndvi"] == 0.61
    assert ev["yield_history"][0]["actual_yield"] == 58.0

    hist = client.get("/api/decisions?field=SFX001&source=pipeline", headers=manager).json()
    assert hist["total"] == 1
    d = hist["items"][0]
    assert d["decision_type"] == "approved" and d["status"] == "implemented"
    assert d["decided_by"] == "Agronomist AGR-03" and d["trigger_source"] == "Scouting"
    assert d["risk_level"] is not None  # linked to the scorecard week covering the action date

    # Re-running is idempotent.
    again = S.load(db, _extract())
    db.commit()
    assert again["decisions_created"] == 0 and again["decisions_updated"] == 1
    assert client.get("/api/decisions?field=SFX001", headers=manager).json()["total"] == 1


def test_decision_filter_options(client, manager):
    r = client.get("/api/decisions/filters", headers=manager)
    assert r.status_code == 200 and "trigger_sources" in r.json()


def test_sync_status_and_admin_only_trigger(client, manager, admin):
    status = client.get("/api/sync/status", headers=manager).json()
    assert status["configured"] is False and status["env"] is None
    env = client.get("/api/sync/status", headers=admin).json()["env"]
    assert env["SNOWFLAKE_PASSWORD"] == "NOT SET" and env["SNOWFLAKE_DATABASE"].startswith("YIEL")
    assert client.post("/api/sync", headers=manager).status_code == 403
    r = client.post("/api/sync", headers=admin)
    assert r.status_code == 503 and r.json()["code"] == "snowflake_unavailable"


def test_sync_run_history_is_admin_only(db, client, manager, admin):
    assert client.get("/api/sync/runs", headers=manager).status_code == 403
    now = utcnow()
    db.add(SyncRun(status="failed", started_at=now - timedelta(hours=1), finished_at=now, error="boom"))
    db.add(SyncRun(status="success", started_at=now, finished_at=now, stats={"fields": 3}))
    db.commit()
    runs = client.get("/api/sync/runs?limit=5", headers=admin).json()
    assert [r["status"] for r in runs][:2] == ["success", "failed"]
    assert runs[0]["stats"] == {"fields": 3}


def test_sync_schedule_admin_only_and_validated(client, manager, admin):
    assert client.get("/api/sync/schedule", headers=manager).status_code == 403
    assert client.put("/api/sync/schedule", headers=manager, json={"enabled": True, "interval_hours": 24}).status_code == 403
    off = client.get("/api/sync/schedule", headers=admin).json()
    assert off["enabled"] is False and off["next_run_at"] is None and 24 in off["interval_options"]
    bad = client.put("/api/sync/schedule", headers=admin, json={"enabled": True, "interval_hours": 5})
    assert bad.status_code == 400 and bad.json()["code"] == "invalid_interval"

    first = (utcnow() + timedelta(hours=2)).isoformat()
    on = client.put("/api/sync/schedule", headers=admin, json={"enabled": True, "interval_hours": 6, "next_run_at": first})
    assert on.status_code == 200
    body = on.json()
    assert body["enabled"] and body["interval_hours"] == 6 and body["updated_by"] == "Test Admin"
    assert datetime.fromisoformat(body["next_run_at"]) > utcnow()
    # A start time in the past rolls forward on the interval grid.
    past = (utcnow() - timedelta(hours=13)).isoformat()
    rolled = client.put("/api/sync/schedule", headers=admin, json={"enabled": True, "interval_hours": 6, "next_run_at": past}).json()
    assert utcnow() < datetime.fromisoformat(rolled["next_run_at"]) <= utcnow() + timedelta(hours=6)
    client.put("/api/sync/schedule", headers=admin, json={"enabled": False, "interval_hours": 24})


def test_scheduler_tick_claims_once_and_records_scheduled_run(db, monkeypatch):
    from app.models import SyncSchedule
    from app.services import sync_scheduler

    calls = []

    def fake_run_sync(session, user=None, run=None):
        calls.append(run.id)
        run.status, run.finished_at, run.stats = "success", utcnow(), {"fields": 1}
        session.commit()
        return run

    monkeypatch.setattr(S, "ensure_configured", lambda: None)
    monkeypatch.setattr(S, "run_sync", fake_run_sync)
    now = utcnow()
    schedule = sync_scheduler.get_schedule(db)
    schedule.enabled, schedule.interval_hours, schedule.next_run_at = True, 24, now - timedelta(minutes=1)
    db.commit()

    run_id = sync_scheduler.tick(now)
    assert run_id is not None and calls == [run_id]
    assert db.get(SyncRun, run_id).trigger == "scheduled"
    # Already claimed: the next slot is a day later, so a second tick (another worker) does nothing.
    assert sync_scheduler.tick(now) is None and len(calls) == 1
    db.expire_all()
    assert db.get(SyncSchedule, 1).next_run_at > now + timedelta(hours=23)

    schedule = db.get(SyncSchedule, 1)
    schedule.enabled, schedule.next_run_at = False, None
    db.commit()


def test_all_notebook_risk_levels():
    # CRITICAL: score >= 75 from notebook cell 6, mapped to HIGH, raw level preserved in flags
    crit = S.scorecard_to_record(scorecard_row(RISK_LEVEL="CRITICAL", OVERALL_RISK_SCORE=82))
    assert crit is not None
    assert crit.risk_level == RiskLevel.HIGH
    assert crit.overall_risk_score == 0.82
    assert crit.data_quality_flags.get("raw_risk_level") == "CRITICAL"

    # HIGH
    high = S.scorecard_to_record(scorecard_row(RISK_LEVEL="HIGH", OVERALL_RISK_SCORE=65))
    assert high is not None
    assert high.risk_level == RiskLevel.HIGH

    # MODERATE
    mod = S.scorecard_to_record(scorecard_row(RISK_LEVEL="MODERATE", OVERALL_RISK_SCORE=35))
    assert mod is not None
    assert mod.risk_level == RiskLevel.MEDIUM

    # LOW
    low = S.scorecard_to_record(scorecard_row(RISK_LEVEL="LOW", OVERALL_RISK_SCORE=15))
    assert low is not None
    assert low.risk_level == RiskLevel.LOW

    # INSUFFICIENT_DATA
    insuf = S.scorecard_to_record(
        scorecard_row(RISK_LEVEL="INSUFFICIENT_DATA", OVERALL_RISK_SCORE=60)
    )
    assert insuf is not None
    assert insuf.insufficient_data is True
    assert insuf.risk_level == RiskLevel.HIGH
    assert insuf.data_quality_flags.get("overall") == "insufficient_data"

    # NO_DATA: skipped, returns None
    nodata = S.scorecard_to_record(scorecard_row(RISK_LEVEL="NO_DATA", OVERALL_RISK_SCORE=None))
    assert nodata is None
    rec, reason = S.scorecard_row_result(scorecard_row(RISK_LEVEL="NO_DATA", OVERALL_RISK_SCORE=0))
    assert rec is None and reason == "no_data"


def test_top_risk_drivers_rank_1_equals_dominant_driver(db, client, manager):
    # Use existing synced snapshot from SFX001
    f = client.get("/api/fields/SFX001", headers=manager).json()
    assert f["snapshot"] is not None
    # Verify top_drivers list is in response
    top = f["snapshot"].get("top_drivers") or f["risk"].get("top_drivers")
    assert top is not None and len(top) > 0
    # Rank 1 driver equals dominant_driver / primary_driver
    assert top[0]["rank"] == 1
    assert top[0]["key"] == f["snapshot"]["dominant_driver"]
    assert top[0]["key"] == f["risk"]["primary_driver"]

    # Verify descending ordering of weighted_score
    weighted_scores = [d["weighted_score"] for d in top]
    assert weighted_scores == sorted(weighted_scores, reverse=True)


def test_sync_with_critical_rows_and_decision_output(db, client, manager):
    from app.services.decision_engine import build_decision_output

    # Prepare extract data with CRITICAL risk row
    ext = _extract()
    ext["scorecard"].append(
        scorecard_row(
            field="SFX001",
            week=7,
            OVERALL_RISK_SCORE=88.0,
            RISK_LEVEL="CRITICAL",
            PEST_RISK_SCORE=90.0,
            DOMINANT_RISK_DRIVER="PEST",
        )
    )
    stats = S.load(db, ext)
    db.commit()

    assert stats["scorecard_rejected"] == 0

    # Verify decision output for the field with CRITICAL row
    out = build_decision_output(db, "SFX001")
    assert out.risk_score == 0.88
    assert out.risk_level == RiskLevel.HIGH
    assert out.review_required is True
    assert out.primary_driver == "pest"
    assert out.priority in (Priority.CRITICAL, Priority.HIGH, "critical", "high")


def test_evidence_yield_forecast_and_season_intelligence(db, client, manager):
    extract_data = _extract()
    extract_data["yield_forecast"] = [
        {
            "FIELD_ID": "SFX001",
            "SEASON_YEAR": 2026,
            "WEEK_INDEX": 5,
            "FORECAST_YIELD": 185.4,
            "FORECAST_LOWER_BOUND": 170.0,
            "FORECAST_UPPER_BOUND": 200.0,
            "FORECAST_CONFIDENCE": 0.88,
            "FORECAST_STATUS": "PROVISIONAL",
            "MODEL_NAME": "Yield Forecasting XGBoost Model",
            "MODEL_VERSION": "xgboost_yield_forecast_v1",
            "DATA_COMPLETENESS": 0.95,
            "FORECAST_GENERATED_AT": datetime(2026, 6, 1, 10, 0),
        }
    ]
    extract_data["shap_explanations"] = [
        {
            "FIELD_ID": "SFX001",
            "SEASON_YEAR": 2026,
            "WEEK_INDEX": 5,
            "XGBOOST_FORECAST": 185.4,
            "TOP_FEATURE_1": "Previous Season Yield",
            "TOP_SHAP_1": 42.5,
            "TOP_FEATURE_2": "Historical Mean Yield",
            "TOP_SHAP_2": 8.1,
            "TOP_FEATURE_3": "SDE GDD Deviation",
            "TOP_SHAP_3": -3.2,
            "TOP_FEATURE_4": "NDVI Stress Score",
            "TOP_SHAP_4": -1.1,
            "TOP_FEATURE_5": "Weekly Rainfall",
            "TOP_SHAP_5": 0.5,
        }
    ]
    extract_data["intelligence"] = [
        {
            "FIELD_ID": "SFX001",
            "SEASON_YEAR": 2026,
            "WEEK_INDEX": 5,
            "INTELLIGENCE_STATE": "SUSTAINED_DEVIATION",
            "DEVIATION_STATE": "DEVIATING",
            "DEVIATION_LEVEL": "MODERATE",
            "DEVIATION_DIRECTION": "NEGATIVE",
            "DEVIATION_CONFIDENCE": "HIGH",
            "SEASON_PROGRESSION": "DELAYED_PROGRESS",
            "VEGETATION_CONDITION": "VEGETATION_STRESS",
            "PRESSURE_CONDITION": "HIGH_PRESSURE",
            "PRIMARY_ANALYTICAL_DRIVER": "WEATHER",
            "ANALYSIS_EVIDENCE_LEVEL": "STRONG",
            "DEVIATION_ONSET_WEEK": 3,
            "DEVIATION_DURATION_WEEKS": 2,
            "MODEL_VERSION": "SI_V1.0",
        }
    ]

    S.load(db, extract_data)
    db.commit()

    ev = client.get("/api/fields/SFX001/evidence", headers=manager).json()
    assert ev["field_code"] == "SFX001"
    assert ev["season_year"] == 2026

    # Yield forecast assertions
    yf = ev["yield_forecast"]
    assert yf is not None
    assert yf["forecast"] == 185.4
    assert yf["predicted_yield"] == 185.4
    assert yf["unit"] == "bu/acre"
    assert yf["confidence"] == 0.88
    assert yf["lower"] == 170.0
    assert yf["upper"] == 200.0
    assert len(yf["shap_explanations"]) == 5
    assert yf["shap_explanations"][0] == {"feature": "Previous Season Yield", "impact": 42.5}
    assert yf["shap_explanations"][2] == {"feature": "SDE GDD Deviation", "impact": -3.2}

    # Season intelligence assertions
    si = ev["season_intelligence"]
    assert si is not None
    assert si["state"] == "SUSTAINED_DEVIATION"
    assert si["deviation_state"] == "DEVIATING"
    assert si["deviation_level"] == "MODERATE"
    assert si["risk_level"] == "MODERATE"
    assert si["confidence"] == "HIGH"
    assert si["primary_driver"] == "WEATHER"
    assert si["deviation_duration_weeks"] == 2

    # Dedicated sub-endpoints
    yf_direct = client.get("/api/fields/SFX001/yield-forecast", headers=manager).json()
    assert yf_direct["forecast"] == 185.4
    assert yf_direct["predicted_yield"] == 185.4
    assert len(yf_direct["shap_explanations"]) == 5

    si_direct = client.get("/api/fields/SFX001/season-intelligence", headers=manager).json()
    assert si_direct["state"] == "SUSTAINED_DEVIATION"
    assert si_direct["deviation_state"] == "DEVIATING"
    assert si_direct["risk_level"] == "MODERATE"
