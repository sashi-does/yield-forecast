import enum
from typing import Type

from sqlalchemy import Enum as SAEnum


class StrEnum(str, enum.Enum):
    def __str__(self) -> str:  # pragma: no cover
        return self.value


class UserRole(StrEnum):
    ADMIN = "admin"
    AGRONOMIST = "agronomist"
    FIELD_MANAGER = "field_manager"


class RiskLevel(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"


class FieldStatus(StrEnum):
    MONITORING = "monitoring"
    UNDER_INVESTIGATION = "under_investigation"
    IN_REVIEW = "in_review"
    ACTION_PLANNED = "action_planned"


class AlertType(StrEnum):
    HIGH_RISK = "high_risk"
    INCREASING_RISK = "increasing_risk"
    LOW_CONFIDENCE = "low_confidence"
    MISSING_DATA = "missing_data"
    FIELD_DEVIATION = "field_deviation"
    INVESTIGATION_REQUIRED = "investigation_required"
    REVIEW_REQUIRED = "review_required"


class Priority(StrEnum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class AlertStatus(StrEnum):
    NEW = "new"
    ACKNOWLEDGED = "acknowledged"
    IN_REVIEW = "in_review"
    RESOLVED = "resolved"


class InvestigationStatus(StrEnum):
    OPEN = "open"
    ESCALATED = "escalated"
    SENT_FOR_REVIEW = "sent_for_review"
    CLOSED = "closed"


class EntryKind(StrEnum):
    OBSERVATION = "observation"
    NOTE = "note"
    ACTION = "action"
    ESCALATION = "escalation"
    STATUS_CHANGE = "status_change"


class ReviewStatus(StrEnum):
    PENDING = "pending"
    IN_REVIEW = "in_review"
    COMPLETED = "completed"


class DecisionType(StrEnum):
    APPROVED = "approved"
    MODIFIED = "modified"
    REJECTED = "rejected"
    FURTHER_INVESTIGATION = "further_investigation"


class DecisionStatus(StrEnum):
    ACTIVE = "active"
    IMPLEMENTED = "implemented"
    SUPERSEDED = "superseded"


def db_enum(enum_cls: Type[enum.Enum], name: str) -> SAEnum:
    """Portable enum column: stored as VARCHAR + CHECK using the enum *values*."""
    return SAEnum(
        enum_cls,
        name=name,
        native_enum=False,
        create_constraint=True,
        length=32,
        values_callable=lambda cls: [m.value for m in cls],
        validate_strings=True,
    )
