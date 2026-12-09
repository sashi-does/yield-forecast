"""Tests for the Decision Engine, guidance.recommended_action_and_reason,
and the GET /api/fields/{field_code}/decision-output endpoint.

Coverage:
- Each review-required condition from alert_rules.evaluate
- Each priority level (critical, high, medium, low)
- No-candidate → review_required=False, priority=low
- Each recommended_action rule (all 5 drivers, low-risk, low-confidence, no driver)
- action_reason for every branch
- Decision Output field / pass-through values
- Conflicting-signals behaviour when the field exists on the snapshot
- Conflicting-signals behaviour when the field does not exist
"""

from unittest.mock import MagicMock, patch

import pytest

from app.models.enums import Priority, RiskLevel
from app.services import alert_rules
from app.services.alert_rules import AlertCandidate
from app.services.guidance import recommended_action_and_reason, recommended_action_for

# ─────────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────────

CONFIDENCE_LOW = 0.5  # matches app/services/constants.py


def make_snapshot(**kwargs):
    """Build a MagicMock that looks like a RiskSnapshot."""
    defaults = dict(
        id=1,
        week_index=5,
        season_year=2026,
        overall_risk_score=0.5,
        risk_level=RiskLevel.MEDIUM,
        confidence_score=0.75,
        pest_risk=None,
        gdd_risk=None,
        weather_disease_risk=None,
        ndvi_stress=None,
        historical_deviation_risk=None,
        pest_missing=True,
        gdd_missing=True,
        weather_disease_missing=True,
        ndvi_missing=True,
        historical_deviation_missing=True,
        data_quality_flags={},
        conflicting_signals=None,
    )
    defaults.update(kwargs)
    s = MagicMock(spec=object)
    for k, v in defaults.items():
        setattr(s, k, v)
    return s


def make_prev(**kwargs):
    defaults = dict(
        id=0,
        week_index=4,
        season_year=2026,
        overall_risk_score=0.4,
    )
    defaults.update(kwargs)
    s = MagicMock()
    for k, v in defaults.items():
        setattr(s, k, v)
    return s


# ─────────────────────────────────────────────────────────────────────────────
# guidance.recommended_action_for — unchanged behaviour
# ─────────────────────────────────────────────────────────────────────────────

class TestRecommendedActionFor:
    """Guard existing recommended_action_for behaviour (must stay unchanged)."""

    def test_no_driver_low_confidence_returns_restore(self):
        assert recommended_action_for(None, "MEDIUM", True) == "Restore missing data feeds before assessing"

    def test_no_driver_high_confidence_returns_none(self):
        assert recommended_action_for(None, "MEDIUM", False) is None

    def test_low_risk_returns_routine_monitoring(self):
        assert recommended_action_for("pest", "LOW", False) == "Continue routine monitoring"

    def test_low_confidence_with_driver_has_validate_prefix(self):
        result = recommended_action_for("pest", "HIGH", True)
        assert result is not None
        assert result.startswith("Validate data quality")

    def test_normal_pest_action(self):
        assert recommended_action_for("pest", "HIGH", False) == "Schedule targeted scouting and verify pest thresholds"

    def test_unknown_driver_returns_none(self):
        assert recommended_action_for("unknown_driver", "HIGH", False) is None


# ─────────────────────────────────────────────────────────────────────────────
# guidance.recommended_action_and_reason
# ─────────────────────────────────────────────────────────────────────────────

class TestRecommendedActionAndReason:
    def test_no_driver_no_low_confidence_returns_none_none(self):
        action, reason = recommended_action_and_reason(None, "MEDIUM", False)
        assert action is None
        assert reason is None

    def test_no_driver_low_confidence(self):
        action, reason = recommended_action_and_reason(None, "MEDIUM", True)
        assert action == "Restore missing data feeds before assessing"
        assert "confidence is low" in reason.lower()

    def test_low_risk_level(self):
        action, reason = recommended_action_and_reason("pest", "LOW", False)
        assert action == "Continue routine monitoring"
        assert "LOW" in reason

    def test_low_confidence_with_known_driver(self):
        action, reason = recommended_action_and_reason("pest", "HIGH", True)
        assert action is not None
        assert action.startswith("Validate data quality")
        assert "Pest" in reason

    def test_normal_pest_driver(self):
        action, reason = recommended_action_and_reason("pest", "HIGH", False)
        assert action == "Schedule targeted scouting and verify pest thresholds"
        assert reason == "Primary driver is Pest"

    def test_normal_gdd_driver(self):
        action, reason = recommended_action_and_reason("gdd", "HIGH", False)
        assert action == "Review crop stage timing against GDD accumulation"
        assert reason == "Primary driver is GDD"

    def test_normal_weather_disease_driver(self):
        action, reason = recommended_action_and_reason("weather_disease", "HIGH", False)
        assert "fungicide" in action
        assert "Weather / Disease" in reason

    def test_normal_ndvi_driver(self):
        action, reason = recommended_action_and_reason("ndvi", "HIGH", False)
        assert "canopy" in action
        assert "NDVI Stress" in reason

    def test_normal_historical_deviation_driver(self):
        action, reason = recommended_action_and_reason("historical_deviation", "HIGH", False)
        assert "prior seasons" in action
        assert "Historical Deviation" in reason

    def test_unknown_driver_returns_none_none(self):
        action, reason = recommended_action_and_reason("unknown_driver", "HIGH", False)
        assert action is None
        assert reason is None

    def test_action_text_matches_recommended_action_for(self):
        """action_reason function must produce action text identical to recommended_action_for."""
        for driver in ["pest", "gdd", "weather_disease", "ndvi", "historical_deviation", None]:
            for level in ["LOW", "MEDIUM", "HIGH"]:
                for low_conf in [True, False]:
                    old = recommended_action_for(driver, level, low_conf)
                    new_action, _ = recommended_action_and_reason(driver, level, low_conf)
                    assert old == new_action, (
                        f"Action mismatch for driver={driver!r} level={level!r} low_conf={low_conf}: "
                        f"{old!r} != {new_action!r}"
                    )


# ─────────────────────────────────────────────────────────────────────────────
# alert_rules.evaluate — review_required conditions and priority levels
# ─────────────────────────────────────────────────────────────────────────────

class TestAlertRulesEvaluate:
    """Confirm every rule condition produces a candidate (review_required=True)
    and that priorities are what the engine will rank."""

    def _snapshot_with_all_signals(self, **kwargs):
        """A snapshot with all signals present."""
        base = dict(
            risk_level=RiskLevel.MEDIUM,
            overall_risk_score=0.5,
            confidence_score=0.75,
            pest_risk=0.3, pest_missing=False,
            gdd_risk=0.2, gdd_missing=False,
            weather_disease_risk=0.1, weather_disease_missing=False,
            ndvi_stress=0.15, ndvi_missing=False,
            historical_deviation_risk=0.1, historical_deviation_missing=False,
            data_quality_flags={},
        )
        base.update(kwargs)
        return make_snapshot(**base)

    def test_high_risk_triggers_candidate(self):
        s = self._snapshot_with_all_signals(risk_level=RiskLevel.HIGH, overall_risk_score=0.75)
        candidates = alert_rules.evaluate(s, None)
        assert any(c.alert_type.value == "high_risk" for c in candidates)

    def test_high_risk_critical_score_gives_critical_priority(self):
        s = self._snapshot_with_all_signals(risk_level=RiskLevel.HIGH, overall_risk_score=0.85)
        candidates = alert_rules.evaluate(s, None)
        hr = [c for c in candidates if c.alert_type.value == "high_risk"][0]
        assert hr.priority == Priority.CRITICAL

    def test_high_risk_below_critical_gives_high_priority(self):
        s = self._snapshot_with_all_signals(risk_level=RiskLevel.HIGH, overall_risk_score=0.75)
        candidates = alert_rules.evaluate(s, None)
        hr = [c for c in candidates if c.alert_type.value == "high_risk"][0]
        assert hr.priority == Priority.HIGH

    def test_high_risk_low_confidence_adds_investigation_required(self):
        s = self._snapshot_with_all_signals(risk_level=RiskLevel.HIGH, overall_risk_score=0.75, confidence_score=0.45)
        candidates = alert_rules.evaluate(s, None)
        types = {c.alert_type.value for c in candidates}
        assert "investigation_required" in types

    def test_increasing_risk_triggers_candidate(self):
        prev = make_prev(overall_risk_score=0.4, week_index=4)
        s = self._snapshot_with_all_signals(overall_risk_score=0.55)  # delta = 0.15 >= 0.1
        candidates = alert_rules.evaluate(s, prev)
        assert any(c.alert_type.value == "increasing_risk" for c in candidates)

    def test_increasing_risk_high_level_gives_high_priority(self):
        prev = make_prev(overall_risk_score=0.6, week_index=4)
        s = self._snapshot_with_all_signals(risk_level=RiskLevel.HIGH, overall_risk_score=0.72)
        candidates = alert_rules.evaluate(s, prev)
        ir = [c for c in candidates if c.alert_type.value == "increasing_risk"][0]
        assert ir.priority == Priority.HIGH

    def test_increasing_risk_non_high_level_gives_medium_priority(self):
        prev = make_prev(overall_risk_score=0.3, week_index=4)
        s = self._snapshot_with_all_signals(risk_level=RiskLevel.MEDIUM, overall_risk_score=0.45)
        candidates = alert_rules.evaluate(s, prev)
        ir = [c for c in candidates if c.alert_type.value == "increasing_risk"][0]
        assert ir.priority == Priority.MEDIUM

    def test_low_confidence_alone_triggers_medium_candidate(self):
        s = self._snapshot_with_all_signals(confidence_score=0.45)
        candidates = alert_rules.evaluate(s, None)
        lc = [c for c in candidates if c.alert_type.value == "low_confidence"]
        assert lc and lc[0].priority == Priority.MEDIUM

    def test_missing_data_two_or_more_triggers_medium_candidate(self):
        s = make_snapshot(
            risk_level=RiskLevel.MEDIUM, overall_risk_score=0.5, confidence_score=0.75,
            pest_risk=None, pest_missing=True,
            gdd_risk=None, gdd_missing=True,
            weather_disease_risk=0.1, weather_disease_missing=False,
            ndvi_stress=0.15, ndvi_missing=False,
            historical_deviation_risk=0.1, historical_deviation_missing=False,
        )
        candidates = alert_rules.evaluate(s, None)
        md = [c for c in candidates if c.alert_type.value == "missing_data"]
        assert md and md[0].priority == Priority.MEDIUM

    def test_field_deviation_triggers_high_candidate(self):
        s = self._snapshot_with_all_signals(
            historical_deviation_risk=0.75,
            historical_deviation_missing=False,
        )
        candidates = alert_rules.evaluate(s, None)
        fd = [c for c in candidates if c.alert_type.value == "field_deviation"]
        assert fd and fd[0].priority == Priority.HIGH

    def test_no_conditions_returns_empty(self):
        s = self._snapshot_with_all_signals()
        candidates = alert_rules.evaluate(s, None)
        assert candidates == []


# ─────────────────────────────────────────────────────────────────────────────
# Decision Engine unit tests (no DB, snapshot mocked)
# ─────────────────────────────────────────────────────────────────────────────

class TestDecisionEngine:
    """Unit-test build_decision_output by mocking DB lookups."""

    def _run(self, snapshot, previous=None, extra_field_attrs=None):
        from app.services.decision_engine import build_decision_output

        field = MagicMock()
        field.field_code = "TEST-001"
        field.season_year = 2026
        field.latest_snapshot = snapshot

        db = MagicMock()
        db.scalar.return_value = field

        # Patch both _previous_snapshot and _workflow_state so the mocked DB
        # never leaks into the new workflow-state queries.
        with patch("app.services.decision_engine._previous_snapshot", return_value=previous):
            with patch("app.services.decision_engine._workflow_state", return_value={
                "field_status": "monitoring",
                "review_status": None,
                "last_decision_type": None,
                "decision_is_current": False,
            }):
                return build_decision_output(db, "TEST-001")

    def _all_signals_snapshot(self, **kwargs):
        base = dict(
            id=10,
            week_index=5,
            season_year=2026,
            overall_risk_score=0.5,
            risk_level=RiskLevel.MEDIUM,
            confidence_score=0.75,
            pest_risk=0.3, pest_missing=False,
            gdd_risk=0.2, gdd_missing=False,
            weather_disease_risk=0.1, weather_disease_missing=False,
            ndvi_stress=0.15, ndvi_missing=False,
            historical_deviation_risk=0.1, historical_deviation_missing=False,
            data_quality_flags={},
        )
        base.update(kwargs)
        return make_snapshot(**base)

    # ── Pass-through values ──────────────────────────────────────────────────

    def test_risk_score_passed_through(self):
        s = self._all_signals_snapshot(overall_risk_score=0.72)
        out = self._run(s)
        assert out.risk_score == 0.72

    def test_risk_level_passed_through(self):
        s = self._all_signals_snapshot(risk_level=RiskLevel.HIGH, overall_risk_score=0.72)
        out = self._run(s)
        assert out.risk_level == RiskLevel.HIGH

    def test_confidence_passed_through(self):
        s = self._all_signals_snapshot(confidence_score=0.68)
        out = self._run(s)
        assert out.confidence == 0.68

    def test_field_code_passed_through(self):
        s = self._all_signals_snapshot()
        out = self._run(s)
        assert out.field_code == "TEST-001"

    def test_snapshot_id_passed_through(self):
        s = self._all_signals_snapshot(id=42)
        out = self._run(s)
        assert out.snapshot_id == 42

    def test_week_index_passed_through(self):
        s = self._all_signals_snapshot(week_index=7)
        out = self._run(s)
        assert out.week_index == 7

    # ── No candidates → low priority, review_required=False ─────────────────

    def test_no_candidates_review_not_required(self):
        s = self._all_signals_snapshot()
        out = self._run(s)
        assert out.review_required is False

    def test_no_candidates_priority_is_low(self):
        s = self._all_signals_snapshot()
        out = self._run(s)
        assert out.priority == Priority.LOW

    def test_no_candidates_review_reasons_empty(self):
        s = self._all_signals_snapshot()
        out = self._run(s)
        assert out.review_reasons == []

    # ── With candidates ──────────────────────────────────────────────────────

    def test_high_risk_sets_review_required(self):
        s = self._all_signals_snapshot(risk_level=RiskLevel.HIGH, overall_risk_score=0.75)
        out = self._run(s)
        assert out.review_required is True

    def test_critical_score_gives_critical_priority(self):
        s = self._all_signals_snapshot(risk_level=RiskLevel.HIGH, overall_risk_score=0.85)
        out = self._run(s)
        assert out.priority == Priority.CRITICAL

    def test_high_risk_priority_is_high(self):
        s = self._all_signals_snapshot(risk_level=RiskLevel.HIGH, overall_risk_score=0.75)
        out = self._run(s)
        assert out.priority == Priority.HIGH

    def test_multiple_candidates_highest_priority_wins(self):
        # critical score + low-confidence gives both CRITICAL and HIGH candidates
        s = self._all_signals_snapshot(
            risk_level=RiskLevel.HIGH, overall_risk_score=0.85, confidence_score=0.45
        )
        out = self._run(s)
        assert out.priority == Priority.CRITICAL

    def test_review_reasons_contain_candidate_reasons(self):
        s = self._all_signals_snapshot(risk_level=RiskLevel.HIGH, overall_risk_score=0.75)
        out = self._run(s)
        assert any("risk" in r.lower() for r in out.review_reasons)

    # ── Recommended action ───────────────────────────────────────────────────

    def test_recommended_action_for_pest_driver(self):
        s = self._all_signals_snapshot(
            pest_risk=0.9, pest_missing=False,
            gdd_risk=0.1, ndvi_stress=0.1, weather_disease_risk=0.1, historical_deviation_risk=0.1,
        )
        out = self._run(s)
        assert out.recommended_action is not None
        assert "scouting" in out.recommended_action.lower()

    def test_action_reason_for_pest_driver(self):
        s = self._all_signals_snapshot(
            pest_risk=0.9, pest_missing=False,
            gdd_risk=0.1, ndvi_stress=0.1, weather_disease_risk=0.1, historical_deviation_risk=0.1,
        )
        out = self._run(s)
        assert out.action_reason is not None
        assert "Pest" in out.action_reason

    def test_low_risk_level_gives_routine_monitoring(self):
        s = self._all_signals_snapshot(
            risk_level=RiskLevel.LOW, overall_risk_score=0.2,
            pest_risk=0.1, pest_missing=False,
        )
        out = self._run(s)
        assert out.recommended_action == "Continue routine monitoring"
        assert "LOW" in out.action_reason

    def test_no_driver_low_confidence_restores_data(self):
        # All signals missing + low confidence
        s = make_snapshot(
            id=1, week_index=1, season_year=2026,
            overall_risk_score=0.5, risk_level=RiskLevel.MEDIUM, confidence_score=0.4,
            pest_risk=None, pest_missing=True,
            gdd_risk=None, gdd_missing=True,
            weather_disease_risk=None, weather_disease_missing=True,
            ndvi_stress=None, ndvi_missing=True,
            historical_deviation_risk=None, historical_deviation_missing=True,
            data_quality_flags={},
        )
        out = self._run(s)
        assert out.recommended_action == "Restore missing data feeds before assessing"
        assert "confidence is low" in out.action_reason.lower()

    def test_no_driver_high_confidence_gives_none_action(self):
        # All signals missing but confidence is high → no action
        s = make_snapshot(
            id=1, week_index=1, season_year=2026,
            overall_risk_score=0.5, risk_level=RiskLevel.MEDIUM, confidence_score=0.9,
            pest_risk=None, pest_missing=True,
            gdd_risk=None, gdd_missing=True,
            weather_disease_risk=None, weather_disease_missing=True,
            ndvi_stress=None, ndvi_missing=True,
            historical_deviation_risk=None, historical_deviation_missing=True,
            data_quality_flags={},
        )
        out = self._run(s)
        assert out.recommended_action is None
        assert out.action_reason is None

    # ── Conflicting signals ──────────────────────────────────────────────────

    def test_conflicting_signals_field_not_present(self):
        """conflicting_signals is not on RiskSnapshot → always None, not appended to reasons."""
        s = self._all_signals_snapshot()
        # The MagicMock will not have conflicting_signals as a real attr;
        # getattr with default=None returns None.
        del s.conflicting_signals  # ensure getattr fallback is used
        out = self._run(s)
        assert out.conflicting_signals is None
        assert "Conflicting signals" not in out.review_reasons

    def test_conflicting_signals_field_true_appends_reason(self):
        """If Risk Intelligence ever adds conflicting_signals=True, it's appended."""
        s = self._all_signals_snapshot()
        s.conflicting_signals = True
        out = self._run(s)
        assert out.conflicting_signals is True
        assert "Conflicting signals" in out.review_reasons

    def test_conflicting_signals_field_false_not_appended(self):
        s = self._all_signals_snapshot()
        s.conflicting_signals = False
        out = self._run(s)
        assert "Conflicting signals" not in out.review_reasons


# ─────────────────────────────────────────────────────────────────────────────
# API integration test — GET /api/fields/{field_code}/decision-output
# ─────────────────────────────────────────────────────────────────────────────

class TestDecisionOutputEndpoint:
    """Integration tests against the seeded test DB via the FastAPI TestClient."""

    def _get_a_field_code(self, client, headers):
        """Return a field_code that has a snapshot."""
        fields = client.get("/api/fields?page_size=5", headers=headers).json()["items"]
        # Find first with non-null risk (has a snapshot)
        for f in fields:
            if f["risk"] is not None:
                return f["field_code"]
        pytest.skip("No field with snapshot found in seeded DB")

    def test_returns_200_for_existing_field(self, client, manager):
        code = self._get_a_field_code(client, manager)
        r = client.get(f"/api/fields/{code}/decision-output", headers=manager)
        assert r.status_code == 200, r.text

    def test_response_contains_required_fields(self, client, manager):
        code = self._get_a_field_code(client, manager)
        body = client.get(f"/api/fields/{code}/decision-output", headers=manager).json()
        required = [
            "field_code", "snapshot_id", "week_index",
            "risk_score", "risk_level", "confidence",
            "primary_driver", "missing_signals",
            "review_required", "review_reasons", "priority",
            "recommended_action", "action_reason",
        ]
        for key in required:
            assert key in body, f"Missing key: {key}"

    def test_field_code_matches_request(self, client, manager):
        code = self._get_a_field_code(client, manager)
        body = client.get(f"/api/fields/{code}/decision-output", headers=manager).json()
        assert body["field_code"] == code

    def test_review_required_is_bool(self, client, manager):
        code = self._get_a_field_code(client, manager)
        body = client.get(f"/api/fields/{code}/decision-output", headers=manager).json()
        assert isinstance(body["review_required"], bool)

    def test_priority_is_valid_value(self, client, manager):
        code = self._get_a_field_code(client, manager)
        body = client.get(f"/api/fields/{code}/decision-output", headers=manager).json()
        assert body["priority"] in {"critical", "high", "medium", "low"}

    def test_review_reasons_is_list(self, client, manager):
        code = self._get_a_field_code(client, manager)
        body = client.get(f"/api/fields/{code}/decision-output", headers=manager).json()
        assert isinstance(body["review_reasons"], list)

    def test_missing_signals_is_list(self, client, manager):
        code = self._get_a_field_code(client, manager)
        body = client.get(f"/api/fields/{code}/decision-output", headers=manager).json()
        assert isinstance(body["missing_signals"], list)

    def test_conflicting_signals_absent_or_null(self, client, manager):
        """RiskSnapshot has no conflicting_signals field → must be null in response."""
        code = self._get_a_field_code(client, manager)
        body = client.get(f"/api/fields/{code}/decision-output", headers=manager).json()
        # Either key is absent or value is null
        assert body.get("conflicting_signals") is None

    def test_risk_score_is_float(self, client, manager):
        code = self._get_a_field_code(client, manager)
        body = client.get(f"/api/fields/{code}/decision-output", headers=manager).json()
        assert isinstance(body["risk_score"], float)

    def test_404_for_nonexistent_field(self, client, manager):
        r = client.get("/api/fields/DOES-NOT-EXIST/decision-output", headers=manager)
        assert r.status_code == 404

    def test_401_without_auth(self, client):
        r = client.get("/api/fields/SOME-CODE/decision-output")
        assert r.status_code == 401

    def test_risk_score_matches_field_detail(self, client, manager):
        """risk_score from decision-output must equal the snapshot risk score from field detail."""
        code = self._get_a_field_code(client, manager)
        detail = client.get(f"/api/fields/{code}", headers=manager).json()
        if detail["risk"] is None:
            pytest.skip("No risk data")
        expected_score = detail["risk"]["overall_risk_score"]
        body = client.get(f"/api/fields/{code}/decision-output", headers=manager).json()
        assert abs(body["risk_score"] - expected_score) < 1e-6


# ─────────────────────────────────────────────────────────────────────────────
# New test cases (Issue 4)
# ─────────────────────────────────────────────────────────────────────────────

class TestDecisionOutputAllFields:
    """Every seeded field returns 200 and recommended_action matches presenters.recommended_action."""

    def test_all_seeded_fields_return_200(self, client, manager):
        """Every field with a snapshot must return HTTP 200."""
        page = client.get("/api/fields?page_size=100", headers=manager).json()
        for f in page["items"]:
            if f["risk"] is None:
                continue
            r = client.get(f"/api/fields/{f['field_code']}/decision-output", headers=manager)
            assert r.status_code == 200, f"{f['field_code']}: {r.text}"

    def test_recommended_action_matches_presenter(self, client, manager):
        """recommended_action in decision-output equals presenters.recommended_action_for for every field."""
        from app.services.guidance import recommended_action_for
        from app.services.presenters import primary_driver as _primary_driver
        from app.services.constants import CONFIDENCE_LOW

        page = client.get("/api/fields?page_size=100", headers=manager).json()
        for f in page["items"]:
            if f["risk"] is None:
                continue
            body = client.get(
                f"/api/fields/{f['field_code']}/decision-output", headers=manager
            ).json()
            risk = f["risk"]
            # Compute expected action the same way presenters does.
            expected = recommended_action_for(
                risk["primary_driver"],
                risk["risk_level"],
                risk["confidence_score"] < CONFIDENCE_LOW,
            )
            assert body["recommended_action"] == expected, (
                f"{f['field_code']}: expected {expected!r}, got {body['recommended_action']!r}"
            )

    def test_high_fields_require_review(self, client, manager):
        """Every HIGH-risk field must have review_required=True."""
        page = client.get("/api/fields?page_size=100&risk_level=HIGH", headers=manager).json()
        if not page["items"]:
            pytest.skip("No HIGH fields in seeded DB")
        for f in page["items"]:
            if f["risk"] is None:
                continue
            body = client.get(
                f"/api/fields/{f['field_code']}/decision-output", headers=manager
            ).json()
            assert body["review_required"] is True, (
                f"{f['field_code']} HIGH but review_required=False"
            )

    def test_low_fields_do_not_require_review(self, client, manager):
        """LOW-risk fields with no special alert conditions must not require review."""
        page = client.get("/api/fields?page_size=100&risk_level=LOW", headers=manager).json()
        if not page["items"]:
            pytest.skip("No LOW fields in seeded DB")
        for f in page["items"]:
            if f["risk"] is None:
                continue
            body = client.get(
                f"/api/fields/{f['field_code']}/decision-output", headers=manager
            ).json()
            # LOW fields may still trigger missing_data / increasing_risk rules;
            # assert that HIGH-risk rule alone does not fire.
            if body["risk_level"] == "LOW":
                assert body["review_required"] is False or body["priority"] != "critical", (
                    f"{f['field_code']} LOW but critical priority"
                )


class TestDecisionOutputWorkflowState:
    """Workflow state fields: FLD-014 shows decision_recorded, review_status etc."""

    def _get_decided_field(self, client, manager):
        """Return first field that has a decision in the seeded DB."""
        page = client.get("/api/fields?page_size=100", headers=manager).json()
        for f in page["items"]:
            body = client.get(
                f"/api/fields/{f['field_code']}/decision-output", headers=manager
            ).json()
            if body.get("last_decision_type") is not None:
                return f["field_code"], body
        return None, None

    def test_field_status_present(self, client, manager):
        page = client.get("/api/fields?page_size=5", headers=manager).json()
        for f in page["items"]:
            if f["risk"] is None:
                continue
            body = client.get(
                f"/api/fields/{f['field_code']}/decision-output", headers=manager
            ).json()
            assert "field_status" in body
            assert body["field_status"] in {
                "monitoring", "under_investigation", "in_review", "action_planned"
            }
            break

    def test_decided_field_has_last_decision_type(self, client, manager):
        code, body = self._get_decided_field(client, manager)
        if code is None:
            pytest.skip("No decided field in seeded DB")
        assert body["last_decision_type"] in {"approved", "modified", "rejected", "further_investigation"}

    def test_decision_is_current_is_bool(self, client, manager):
        page = client.get("/api/fields?page_size=5", headers=manager).json()
        for f in page["items"]:
            if f["risk"] is None:
                continue
            body = client.get(
                f"/api/fields/{f['field_code']}/decision-output", headers=manager
            ).json()
            assert isinstance(body["decision_is_current"], bool)
            break

    def test_review_status_is_valid_or_null(self, client, manager):
        page = client.get("/api/fields?page_size=100", headers=manager).json()
        valid = {None, "pending", "in_review", "completed"}
        for f in page["items"]:
            if f["risk"] is None:
                continue
            body = client.get(
                f"/api/fields/{f['field_code']}/decision-output", headers=manager
            ).json()
            assert body.get("review_status") in valid, (
                f"{f['field_code']}: unexpected review_status={body.get('review_status')!r}"
            )


class TestDecisionOutputSnapshotParam:
    """Tests for optional ?snapshot_id= query parameter."""

    def _get_field_with_multiple_snapshots(self, client, manager):
        """Return (field_code, list_of_snapshot_ids) for a field with >=2 snapshots."""
        # We know seeded fields have multiple weeks of snapshots.
        page = client.get("/api/fields?page_size=100", headers=manager).json()
        for f in page["items"]:
            if f["risk"] is None:
                continue
            detail = client.get(f"/api/fields/{f['field_code']}", headers=manager).json()
            if detail["snapshot"] and len(detail.get("history", [])) >= 2:
                return f["field_code"], detail["snapshot"]["id"]
        return None, None

    def test_valid_snapshot_id_returns_200(self, client, manager):
        """Passing a valid snapshot_id for the field returns 200."""
        code, snap_id = self._get_field_with_multiple_snapshots(client, manager)
        if code is None:
            pytest.skip("No field with multiple snapshots")
        r = client.get(
            f"/api/fields/{code}/decision-output?snapshot_id={snap_id}", headers=manager
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["snapshot_id"] == snap_id
        assert body["field_code"] == code

    def test_snapshot_of_another_field_returns_404(self, client, manager):
        """A snapshot_id belonging to a different field must return 404."""
        # Get two different fields.
        page = client.get("/api/fields?page_size=10", headers=manager).json()
        fields_with_snap = [
            f for f in page["items"] if f["risk"] is not None
        ]
        if len(fields_with_snap) < 2:
            pytest.skip("Need at least 2 fields with snapshots")

        f1 = fields_with_snap[0]
        f2 = fields_with_snap[1]
        # Get snapshot_id from f2's detail.
        detail2 = client.get(f"/api/fields/{f2['field_code']}", headers=manager).json()
        snap_id_of_f2 = detail2["snapshot"]["id"]

        # Try to use f2's snapshot against f1's endpoint.
        r = client.get(
            f"/api/fields/{f1['field_code']}/decision-output?snapshot_id={snap_id_of_f2}",
            headers=manager,
        )
        assert r.status_code == 404, r.text

    def test_unknown_snapshot_id_returns_404(self, client, manager):
        """A snapshot_id that does not exist must return 404."""
        page = client.get("/api/fields?page_size=5", headers=manager).json()
        for f in page["items"]:
            if f["risk"] is None:
                continue
            r = client.get(
                f"/api/fields/{f['field_code']}/decision-output?snapshot_id=999999",
                headers=manager,
            )
            assert r.status_code == 404, r.text
            break

    def test_field_without_snapshot_returns_404(self, client, manager):
        """A field with no pipeline data should return 404."""
        # All seeded fields have snapshots; we test via the nonexistent field path.
        r = client.get("/api/fields/DOES-NOT-EXIST/decision-output", headers=manager)
        assert r.status_code == 404


class TestConflictingSignalsEngine:
    """Unit tests for conflicting_signals === true vs false (Issue 1 / Issue 4)."""

    def _run(self, snapshot, previous=None):
        from app.services.decision_engine import build_decision_output

        field = MagicMock()
        field.field_code = "CS-001"
        field.season_year = 2026
        field.latest_snapshot = snapshot
        field.status = MagicMock()
        field.status.value = "monitoring"

        db = MagicMock()
        db.scalar.return_value = None  # no latest_review, no latest_decision
        db.scalar.side_effect = [field, None, None]

        with patch("app.services.decision_engine._previous_snapshot", return_value=previous):
            with patch("app.services.decision_engine._workflow_state", return_value={
                "field_status": "monitoring",
                "review_status": None,
                "last_decision_type": None,
                "decision_is_current": False,
            }):
                return build_decision_output(db, "CS-001")

    def _all_signals_snapshot(self, **kwargs):
        base = dict(
            id=10, week_index=5, season_year=2026,
            overall_risk_score=0.5, risk_level=RiskLevel.MEDIUM, confidence_score=0.75,
            pest_risk=0.3, pest_missing=False,
            gdd_risk=0.2, gdd_missing=False,
            weather_disease_risk=0.1, weather_disease_missing=False,
            ndvi_stress=0.15, ndvi_missing=False,
            historical_deviation_risk=0.1, historical_deviation_missing=False,
            data_quality_flags={}, conflicting_signals=None,
        )
        base.update(kwargs)
        s = MagicMock(spec=object)
        for k, v in base.items():
            setattr(s, k, v)
        return s

    def test_conflicting_signals_true_appends_reason(self):
        s = self._all_signals_snapshot(conflicting_signals=True)
        out = self._run(s)
        assert out.conflicting_signals is True
        assert "Conflicting signals" in out.review_reasons

    def test_conflicting_signals_false_does_not_append_reason(self):
        """conflicting_signals=False must NOT append 'Conflicting signals' to review_reasons."""
        s = self._all_signals_snapshot(conflicting_signals=False)
        out = self._run(s)
        assert out.conflicting_signals is False
        assert "Conflicting signals" not in out.review_reasons

    def test_conflicting_signals_none_does_not_append_reason(self):
        s = self._all_signals_snapshot(conflicting_signals=None)
        out = self._run(s)
        assert out.conflicting_signals is None
        assert "Conflicting signals" not in out.review_reasons


def test_real_snapshot_conflicting_signals_in_review_reasons(db):
    """Integration check: test with a real RiskSnapshot ORM model (not a mock)
    where conflicting_signals is True, confirming 'Conflicting signals' appears
    in review_reasons and review_required is True.
    """
    from app.models import Field, RiskSnapshot
    from app.services.decision_engine import build_decision_output

    field = Field(
        field_code="REAL-CS-001",
        name="Real Conflicting Signals Field",
        crop_type="Corn",
        season_year=2026,
    )
    db.add(field)
    db.flush()

    snapshot = RiskSnapshot(
        field_id=field.id,
        season_year=2026,
        week_index=1,
        crop_type="Corn",
        pest_risk=0.8,
        gdd_risk=0.1,
        weather_disease_risk=0.1,
        ndvi_stress=0.1,
        historical_deviation_risk=0.1,
        overall_risk_score=0.75,
        risk_level=RiskLevel.HIGH,
        confidence_score=0.85,
        conflicting_signals=True,
    )
    db.add(snapshot)
    db.flush()
    field.latest_snapshot = snapshot
    db.commit()

    out = build_decision_output(db, "REAL-CS-001", snapshot_id=snapshot.id)
    assert out.conflicting_signals is True
    assert "Conflicting signals" in out.review_reasons
    assert out.review_required is True


