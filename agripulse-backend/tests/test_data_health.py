"""Tests for Data Health API and evaluation logic across 5 health states."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models import Field, FieldEvidence, RiskSnapshot
from app.models.enums import FieldStatus, RiskLevel
from app.schemas.data_health import HealthStatus


def test_data_health_endpoint_healthy(client: TestClient, admin: dict, db: Session):
    # Setup healthy field with observations
    field = Field(
        field_code="FLD-HEALTH-01",
        crop_type="CORN",
        season_year=2026,
        soil_type="Loam",
        status=FieldStatus.MONITORING,
    )
    db.add(field)
    db.flush()

    snapshot = RiskSnapshot(
        field_id=field.id,
        season_year=2026,
        week_index=10,
        crop_type="CORN",
        overall_risk_score=0.25,
        risk_level=RiskLevel.LOW,
        confidence_score=0.90,
        pest_missing=False,
        ndvi_missing=False,
    )
    db.add(snapshot)
    db.flush()

    evidence = FieldEvidence(
        field_id=field.id,
        season_year=2026,
        payload={
            "pest_observations": [{"PEST_COUNT": 2, "OBSERVATION_DATE": "2026-06-01T10:00:00Z"}],
            "ndvi_readings": [{"NDVI_VALUE": 0.75, "ACQUISITION_DATE": "2026-06-02T10:00:00Z"}],
            "weather": [{"TOTAL_PRECIPITATION_INCHES": 1.2, "WEEK_START": "2026-06-01"}],
        },
    )
    db.add(evidence)
    db.commit()

    resp = client.get("/api/fields/FLD-HEALTH-01/data-health?season=2026", headers=admin)
    assert resp.status_code == 200
    data = resp.json()
    assert data["field_code"] == "FLD-HEALTH-01"
    assert data["season_year"] == 2026
    assert data["overall_quality_score"] > 0.8
    assert len(data["sources"]) == 5


def test_missing_data_degrades_confidence_not_low_risk(
    client: TestClient, admin: dict, db: Session
):
    # Setup field with missing pest & NDVI data
    field = Field(
        field_code="FLD-HEALTH-MISSING",
        crop_type="SOYBEANS",
        season_year=2026,
        status=FieldStatus.MONITORING,
    )
    db.add(field)
    db.flush()

    snapshot = RiskSnapshot(
        field_id=field.id,
        season_year=2026,
        week_index=12,
        crop_type="SOYBEANS",
        overall_risk_score=0.45,
        risk_level=RiskLevel.MEDIUM,
        confidence_score=0.60,
        pest_missing=True,
        ndvi_missing=True,
    )
    db.add(snapshot)
    db.flush()

    evidence = FieldEvidence(
        field_id=field.id,
        season_year=2026,
        payload={},
    )
    db.add(evidence)
    db.commit()

    resp = client.get("/api/fields/FLD-HEALTH-MISSING/data-health?season=2026", headers=admin)
    assert resp.status_code == 200
    data = resp.json()
    assert data["overall_status"] in (HealthStatus.MISSING.value, HealthStatus.UNAVAILABLE.value)
    assert data["confidence_degraded"] is True
    assert data["missing_data_count"] >= 2
    # Verify business rule notice is present
    assert "Missing data must NOT be interpreted as low risk" in data["rule_notice"]


def test_invalid_telemetry_detection(
    client: TestClient, admin: dict, db: Session
):
    # Setup field with negative rainfall and out-of-range NDVI
    field = Field(
        field_code="FLD-HEALTH-INVALID",
        crop_type="WHEAT",
        season_year=2026,
        status=FieldStatus.MONITORING,
    )
    db.add(field)
    db.flush()

    evidence = FieldEvidence(
        field_id=field.id,
        season_year=2026,
        payload={
            "ndvi_readings": [{"NDVI_VALUE": 2.5, "ACQUISITION_DATE": "2026-06-01T10:00:00Z"}],
            "weather": [{"TOTAL_PRECIPITATION_INCHES": -5.0, "WEEK_START": "2026-06-01"}],
        },
    )
    db.add(evidence)
    db.commit()

    resp = client.get("/api/fields/FLD-HEALTH-INVALID/data-health?season=2026", headers=admin)
    assert resp.status_code == 200
    data = resp.json()
    assert data["overall_status"] == HealthStatus.INVALID.value
    assert data["invalid_data_count"] >= 1


def test_enterprise_enhancements_breakdown_and_re_evaluate(
    client: TestClient, admin: dict, db: Session
):
    # Setup test field
    field = Field(
        field_code="FLD-HEALTH-ENT",
        crop_type="BARLEY",
        season_year=2026,
        status=FieldStatus.MONITORING,
    )
    db.add(field)
    db.flush()

    evidence = FieldEvidence(
        field_id=field.id,
        season_year=2026,
        payload={
            "pest_observations": [{"PEST_COUNT": 4, "OBSERVATION_DATE": "2026-06-01T10:00:00Z"}],
        },
    )
    db.add(evidence)
    db.commit()

    # Test POST re-evaluate endpoint
    resp = client.post("/api/fields/FLD-HEALTH-ENT/data-health/re-evaluate?season=2026", headers=admin)
    assert resp.status_code == 200
    data = resp.json()

    # 1. SLA Timeline verification
    for src in data["sources"]:
        assert "sla_timeline" in src
        assert len(src["sla_timeline"]) == 30
        assert "remediation_advice" in src

    # 2. Confidence breakdown verification
    assert "confidence_impact_breakdown" in data
    assert "base_confidence" in data
    assert "adjusted_confidence" in data
    assert data["base_confidence"] == 0.95
    assert len(data["confidence_impact_breakdown"]) > 0

