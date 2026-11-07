"""Alert rules evaluated over pipeline outputs on ingestion.

Rules only compare the pipeline's own values with operational thresholds; they
never recompute risk. Open alerts of the same type for a field are refreshed
instead of duplicated.
"""

from dataclasses import dataclass
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Alert, Field, RiskSnapshot
from app.models.enums import AlertStatus, AlertType, Priority, RiskLevel
from app.services.constants import CONFIDENCE_LOW
from app.services.presenters import missing_signals, primary_driver, signal_label

RISING_DELTA = 0.1
DEVIATION_THRESHOLD = 0.7
CRITICAL_SCORE = 0.8


@dataclass
class AlertCandidate:
    alert_type: AlertType
    priority: Priority
    reason: str


def evaluate(snapshot: RiskSnapshot, previous: Optional[RiskSnapshot]) -> List[AlertCandidate]:
    out: List[AlertCandidate] = []
    level = snapshot.risk_level
    score = snapshot.overall_risk_score
    conf = snapshot.confidence_score
    driver = signal_label(primary_driver(snapshot)) or "multiple signals"
    missing = missing_signals(snapshot)

    if level == RiskLevel.HIGH:
        out.append(
            AlertCandidate(
                AlertType.HIGH_RISK,
                Priority.CRITICAL if score >= CRITICAL_SCORE else Priority.HIGH,
                f"High overall risk driven by {driver}",
            )
        )
        if conf < CONFIDENCE_LOW:
            out.append(
                AlertCandidate(
                    AlertType.INVESTIGATION_REQUIRED,
                    Priority.HIGH,
                    "High risk reported with low confidence — field verification required",
                )
            )
    if previous is not None and score - previous.overall_risk_score >= RISING_DELTA:
        out.append(
            AlertCandidate(
                AlertType.INCREASING_RISK,
                Priority.HIGH if level == RiskLevel.HIGH else Priority.MEDIUM,
                f"Risk rose {round((score - previous.overall_risk_score) * 100)} pts since week {previous.week_index}",
            )
        )
    if conf < CONFIDENCE_LOW:
        out.append(
            AlertCandidate(AlertType.LOW_CONFIDENCE, Priority.MEDIUM, f"Confidence dropped to {round(conf * 100)}%")
        )
    if len(missing) >= 2:
        labels = ", ".join(signal_label(k) or k for k in missing)
        out.append(AlertCandidate(AlertType.MISSING_DATA, Priority.MEDIUM, f"Missing signals: {labels}"))
    if (snapshot.historical_deviation_risk or 0) >= DEVIATION_THRESHOLD and not snapshot.historical_deviation_missing:
        out.append(
            AlertCandidate(
                AlertType.FIELD_DEVIATION, Priority.HIGH, "Sustained deviation from the field's historical trajectory"
            )
        )
    return out


def apply(db: Session, field: Field, snapshot: RiskSnapshot, previous: Optional[RiskSnapshot]) -> int:
    """Raise/refresh alerts for a newly ingested snapshot. Returns number of new alerts."""
    created = 0
    for c in evaluate(snapshot, previous):
        existing = db.scalar(
            select(Alert).where(
                Alert.field_id == field.id,
                Alert.alert_type == c.alert_type,
                Alert.status != AlertStatus.RESOLVED,
            )
        )
        if existing:
            existing.snapshot = snapshot
            existing.reason = c.reason
            existing.priority = c.priority
            existing.risk_score = snapshot.overall_risk_score
            existing.confidence_score = snapshot.confidence_score
            continue
        db.add(
            Alert(
                field=field,
                snapshot=snapshot,
                alert_type=c.alert_type,
                priority=c.priority,
                reason=c.reason,
                risk_score=snapshot.overall_risk_score,
                confidence_score=snapshot.confidence_score,
                created_at=snapshot.observed_at,
                updated_at=snapshot.observed_at,
            )
        )
        created += 1
    return created
