"""Translate ORM rows into API response models. No risk calculation lives here —
only selection/ordering of pipeline-provided values."""

from typing import Dict, Iterable, List, Optional, Sequence

from app.models import (
    AgronomistReview,
    Alert,
    Decision,
    Field,
    Investigation,
    InvestigationEntry,
    RiskSnapshot,
    User,
)
from app.schemas.risk import (
    FieldListItem,
    HistoryPoint,
    RiskDriverOut,
    RiskSnapshotOut,
    RiskSummary,
    SignalReading,
)
from app.schemas.workflow import (
    AlertOut,
    DecisionBrief,
    DecisionListItem,
    EntryOut,
    InvestigationDetail,
    InvestigationListItem,
    ReviewBrief,
    ReviewListItem,
)
from app.services.constants import (
    CONFIDENCE_LOW,
    SIGNAL_BY_KEY as SIGNAL_KEYS,
    SIGNAL_WEIGHTS,
    SIGNALS,
    TREND_EPSILON,
)
from app.services.guidance import recommended_action_for


def _name(user: Optional[User]) -> Optional[str]:
    return user.full_name if user else None


def _enum_value(v):
    return getattr(v, "value", v)


# ------------------------------ risk ------------------------------

def missing_signals(s: RiskSnapshot) -> List[str]:
    return [d.key for d in SIGNALS if getattr(s, d.missing_attr) or getattr(s, d.value_attr) is None]


def primary_driver(s: RiskSnapshot) -> Optional[str]:
    # Prefer the pipeline's own DOMINANT_RISK_DRIVER; fall back to the largest signal.
    dominant = getattr(s, "dominant_driver", None)
    if isinstance(dominant, str) and dominant in SIGNAL_KEYS and dominant not in missing_signals(s):
        return dominant
    present = [(getattr(s, d.value_attr), d.key) for d in SIGNALS if d.key not in missing_signals(s)]
    if not present:
        return None
    return max(present)[1]


def signal_label(key: Optional[str]) -> Optional[str]:
    return next((d.label for d in SIGNALS if d.key == key), None)


def top_drivers(s: Optional[RiskSnapshot], limit: int = 3) -> List[RiskDriverOut]:
    """Ranked top-3 risk drivers per snapshot using notebook cell 6 rule:
    score * weight for non-missing signals only, sorted descending.
    """
    if s is None:
        return []
    missing = set(missing_signals(s))
    scored = []
    for d in SIGNALS:
        if d.key in missing:
            continue
        val = getattr(s, d.value_attr, None)
        if val is None:
            continue
        w = SIGNAL_WEIGHTS.get(d.key, 0.0)
        weighted = val * w
        scored.append((weighted, d.key, d.label, val, w))
    if not scored:
        return []
    scored.sort(key=lambda x: x[0], reverse=True)
    return [
        RiskDriverOut(
            key=key,
            label=label,
            score=round(val, 4),
            weight=w,
            weighted_score=round(weighted, 4),
            rank=i + 1,
        )
        for i, (weighted, key, label, val, w) in enumerate(scored[:limit])
    ]


def snapshot_out(s: RiskSnapshot, field_code: str) -> RiskSnapshotOut:
    return RiskSnapshotOut(
        id=s.id,
        field_code=field_code,
        season_year=s.season_year,
        week_index=s.week_index,
        crop_type=s.crop_type,
        pest_risk=s.pest_risk,
        gdd_risk=s.gdd_risk,
        weather_disease_risk=s.weather_disease_risk,
        ndvi_stress=s.ndvi_stress,
        historical_deviation_risk=s.historical_deviation_risk,
        overall_risk_score=s.overall_risk_score,
        risk_level=s.risk_level,
        confidence_score=s.confidence_score,
        missing_signals=missing_signals(s),
        data_quality_score=s.data_quality_score,
        data_quality_flags=s.data_quality_flags or {},
        observed_at=s.observed_at,
        ingested_at=s.ingested_at,
        assessment_id=s.assessment_id,
        risk_lower_bound=s.risk_lower_bound,
        risk_upper_bound=s.risk_upper_bound,
        confidence_level=s.confidence_level,
        is_provisional=s.is_provisional,
        insufficient_data=bool(s.insufficient_data),
        conflicting_signals=s.conflicting_signals,
        dominant_pest=s.dominant_pest,
        dominant_disease=s.dominant_disease,
        dominant_driver=getattr(s, "dominant_driver", None),
        top_drivers=top_drivers(s),
        gdd_direction=s.gdd_direction,
        model_version=s.model_version,
        period_start=s.period_start,
        period_end=s.period_end,
    )


def risk_summary(s: Optional[RiskSnapshot], previous: Optional[RiskSnapshot] = None) -> Optional[RiskSummary]:
    if s is None:
        return None
    driver = primary_driver(s)
    return RiskSummary(
        snapshot_id=s.id,
        week_index=s.week_index,
        overall_risk_score=s.overall_risk_score,
        risk_level=s.risk_level,
        confidence_score=s.confidence_score,
        risk_delta=round(s.overall_risk_score - previous.overall_risk_score, 4) if previous else None,
        primary_driver=driver,
        primary_driver_label=signal_label(driver),
        top_drivers=top_drivers(s),
        missing_signals=missing_signals(s),
        data_quality_score=s.data_quality_score,
        insufficient_data=bool(s.insufficient_data),
        is_provisional=s.is_provisional,
        observed_at=s.observed_at,
    )


def signal_readings(s: Optional[RiskSnapshot], previous: Optional[RiskSnapshot] = None) -> List[SignalReading]:
    if s is None:
        return []
    missing = set(missing_signals(s))
    total = sum(getattr(s, d.value_attr) or 0 for d in SIGNALS if d.key not in missing)
    flags = s.data_quality_flags or {}
    readings = []
    for d in SIGNALS:
        value = None if d.key in missing else getattr(s, d.value_attr)
        prev = getattr(previous, d.value_attr) if previous is not None else None
        delta = round(value - prev, 4) if value is not None and prev is not None else None
        if delta is None:
            trend = "unknown"
        elif delta > TREND_EPSILON:
            trend = "up"
        elif delta < -TREND_EPSILON:
            trend = "down"
        else:
            trend = "flat"
        readings.append(
            SignalReading(
                key=d.key,
                label=d.label,
                value=value,
                previous_value=prev,
                delta=delta,
                trend=trend,
                contribution=round(value / total, 4) if value is not None and total > 0 else None,
                missing=d.key in missing,
                quality_flag=flags.get(d.key),
            )
        )
    return readings


def history_point(s: RiskSnapshot) -> HistoryPoint:
    return HistoryPoint(
        week_index=s.week_index,
        overall_risk_score=s.overall_risk_score,
        confidence_score=s.confidence_score,
        risk_level=s.risk_level,
        pest_risk=s.pest_risk,
        gdd_risk=s.gdd_risk,
        weather_disease_risk=s.weather_disease_risk,
        ndvi_stress=s.ndvi_stress,
        historical_deviation_risk=s.historical_deviation_risk,
        observed_at=s.observed_at,
    )


def recommended_action(s: Optional[RiskSnapshot]) -> Optional[str]:
    if s is None:
        return None
    return recommended_action_for(
        primary_driver(s), _enum_value(s.risk_level), s.confidence_score < CONFIDENCE_LOW
    )


# ------------------------------ fields ------------------------------

def field_item(
    f: Field, previous: Optional[RiskSnapshot] = None, cls=FieldListItem, snapshot: Optional[RiskSnapshot] = None, **extra
) -> FieldListItem:
    """`snapshot` selects which season/week the item describes (default: the field's latest)."""
    latest = snapshot if snapshot is not None else f.latest_snapshot
    return cls(
        id=f.id,
        field_code=f.field_code,
        name=f.name,
        region=f.region,
        area_hectares=f.area_hectares,
        acreage=f.acreage,
        crop_type=latest.crop_type if latest else f.crop_type,
        season_year=latest.season_year if latest else f.season_year,
        status=f.status,
        risk=risk_summary(latest, previous),
        updated_at=latest.observed_at if latest else f.updated_at,
        **extra,
    )


def previous_snapshot_map(snapshots: Iterable[RiskSnapshot], fields: Sequence[Field]) -> Dict[int, RiskSnapshot]:
    """Given candidate snapshots, return field_id -> snapshot immediately preceding the latest."""
    latest_week = {f.id: f.latest_snapshot.week_index for f in fields if f.latest_snapshot}
    season = {f.id: f.latest_snapshot.season_year for f in fields if f.latest_snapshot}
    result: Dict[int, RiskSnapshot] = {}
    for s in snapshots:
        if s.field_id not in latest_week or s.season_year != season[s.field_id]:
            continue
        if s.week_index < latest_week[s.field_id]:
            cur = result.get(s.field_id)
            if cur is None or s.week_index > cur.week_index:
                result[s.field_id] = s
    return result


# ------------------------------ workflow ------------------------------

def alert_out(a: Alert) -> AlertOut:
    return AlertOut(
        id=a.id,
        field_id=a.field_id,
        field_code=a.field.field_code,
        crop_type=a.field.crop_type,
        alert_type=a.alert_type,
        priority=a.priority,
        status=a.status,
        reason=a.reason,
        risk_score=a.risk_score,
        confidence_score=a.confidence_score,
        risk_level=a.snapshot.risk_level if a.snapshot else None,
        investigation_id=a.investigation_id,
        acknowledged_by=_name(a.acknowledged_by),
        resolved_by=_name(a.resolved_by),
        created_at=a.created_at,
        updated_at=a.updated_at,
    )


def entry_out(e: InvestigationEntry) -> EntryOut:
    return EntryOut(id=e.id, kind=e.kind, content=e.content, author_name=_name(e.author), created_at=e.created_at)


def _investigation_base(i: Investigation) -> dict:
    s = i.snapshot
    return dict(
        id=i.id,
        field_code=i.field.field_code,
        crop_type=i.field.crop_type,
        reason=i.reason,
        priority=i.priority,
        status=i.status,
        created_by=_name(i.created_by),
        created_at=i.created_at,
        updated_at=i.updated_at,
        entry_count=len(i.entries),
        risk_level=s.risk_level if s else None,
        risk_score=s.overall_risk_score if s else None,
        confidence_score=s.confidence_score if s else None,
    )


def investigation_item(i: Investigation) -> InvestigationListItem:
    return InvestigationListItem(**_investigation_base(i))


def investigation_detail(i: Investigation) -> InvestigationDetail:
    return InvestigationDetail(
        **_investigation_base(i),
        field_id=i.field_id,
        alert_id=i.alert_id,
        findings=i.findings,
        recommended_action=i.recommended_action,
        notes=i.notes,
        closed_at=i.closed_at,
        entries=[entry_out(e) for e in i.entries],
        reviews=[
            ReviewBrief(
                id=r.id,
                status=r.status,
                submitted_at=r.submitted_at,
                completed_at=r.completed_at,
                decision_type=r.decision.decision_type if r.decision else None,
            )
            for r in i.reviews
        ],
    )


def review_item(r: AgronomistReview) -> ReviewListItem:
    s = r.snapshot
    driver = primary_driver(s) if s else None
    return ReviewListItem(
        id=r.id,
        field_id=r.field_id,
        field_code=r.field.field_code,
        crop_type=r.field.crop_type,
        status=r.status,
        priority=r.investigation.priority,
        risk_level=s.risk_level if s else None,
        risk_score=s.overall_risk_score if s else None,
        confidence_score=s.confidence_score if s else None,
        primary_driver_label=signal_label(driver),
        investigation_id=r.investigation_id,
        investigation_status=r.investigation.status,
        submitted_by=_name(r.submitted_by),
        reviewer=_name(r.reviewer),
        submitted_at=r.submitted_at,
        completed_at=r.completed_at,
    )


def decision_brief(d: Decision) -> DecisionBrief:
    return DecisionBrief(
        id=d.id,
        decision_type=d.decision_type,
        status=d.status,
        final_recommendation=d.final_recommendation,
        reason=d.reason,
        decided_by=_name(d.decided_by) or (f"Agronomist {d.agronomist_ref}" if d.agronomist_ref else None),
        decided_at=d.decided_at,
        suggested_action=d.suggested_action,
    )


def decision_item(d: Decision) -> DecisionListItem:
    s = d.snapshot
    return DecisionListItem(
        id=d.id,
        field_id=d.field_id,
        field_code=d.field.field_code,
        crop_type=d.field.crop_type,
        decision_type=d.decision_type,
        status=d.status,
        reason=d.reason,
        final_recommendation=d.final_recommendation,
        risk_score=s.overall_risk_score if s else None,
        risk_level=s.risk_level if s else None,
        confidence_score=s.confidence_score if s else None,
        decided_by=_name(d.decided_by) or (f"Agronomist {d.agronomist_ref}" if d.agronomist_ref else None),
        decided_at=d.decided_at,
        source=d.source or "app",
        action_type=d.action_type,
        trigger_source=d.trigger_source,
        treatment_outcome=d.treatment_outcome,
        agronomist_ref=d.agronomist_ref,
        action_date=d.action_date,
        season_year=s.season_year if s else (d.action_date.year if d.action_date else None),
    )
