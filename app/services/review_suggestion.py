"""Suggested decision for an agronomist review.

Two parts, both computed from data already in the app (nothing is sent anywhere):

1. Rules on the evidence the reviewer sees: data quality first, then the latest
   pest scouting against its economic threshold, then the risk level.
2. Similar past cases: how agronomists decided earlier cases with the same main
   driver, pest-threshold band and risk level (pipeline field records and in-app
   decisions alike).

On 179 past field decisions, "approve when scouting is at/above threshold and
confidence >= 50%" matched the agronomist 70.9% of the time (always approving: 66.5%).
The suggestion is advisory: the agronomist still chooses and writes the reason.
"""

from datetime import date, timedelta
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models import AgronomistReview, Decision, FieldEvidence, RiskSnapshot
from app.models.enums import DecisionType, RiskLevel
from app.schemas.suggestion import ReviewSuggestion, ScoutingEvidence, SimilarCases
from app.services import presenters as P
from app.services.constants import CONFIDENCE_LOW

BASIS = "rules-v1"
SCOUTING_MAX_AGE_DAYS = 28
MIN_PEERS = 20  # fewer matches than this falls back to a broader comparison
OUTCOME_KEYS = {
    DecisionType.APPROVED: "approved",
    DecisionType.MODIFIED: "modified",
    DecisionType.REJECTED: "rejected",
    DecisionType.FURTHER_INVESTIGATION: "further_investigation",
}


def _reference_date(snapshot: Optional[RiskSnapshot], fallback: Optional[date] = None) -> Optional[date]:
    if snapshot is not None and snapshot.period_end:
        return snapshot.period_end
    return fallback


def latest_scouting(payload: Dict[str, Any], on_or_before: Optional[date]) -> Optional[ScoutingEvidence]:
    """Most recent pest scouting with a threshold, within SCOUTING_MAX_AGE_DAYS before the date."""
    if on_or_before is None:
        return None
    earliest = on_or_before - timedelta(days=SCOUTING_MAX_AGE_DAYS)
    best = None
    for o in payload.get("pest_observations") or []:
        try:
            when = date.fromisoformat(o.get("date") or "")
        except ValueError:
            continue
        if earliest <= when <= on_or_before and o.get("et_ratio") is not None:
            if best is None or when > best[0]:
                best = (when, o)
    if best is None:
        return None
    when, o = best
    return ScoutingEvidence(
        pest=o.get("pest"),
        count=o.get("count"),
        unit=o.get("unit"),
        threshold=o.get("threshold"),
        et_ratio=o.get("et_ratio"),
        scouted_on=when,
    )


def _num(v: Optional[float]) -> str:
    return "—" if v is None else f"{v:,.1f}".rstrip("0").rstrip(".")


def rule_suggestion(snapshot: Optional[RiskSnapshot], scouting: Optional[ScoutingEvidence]) -> Tuple[str, List[str]]:
    if snapshot is None:
        return "request_investigation", ["No pipeline assessment is linked to this review; confirm the field state first."]

    missing = P.missing_signals(snapshot)
    gaps = []
    if snapshot.insufficient_data:
        gaps.append("the pipeline marked this week as insufficient data")
    if snapshot.confidence_score < CONFIDENCE_LOW:
        gaps.append(f"confidence is {round(snapshot.confidence_score * 100)}% (below 50%)")
    if len(missing) >= 2:
        gaps.append(f"{len(missing)} signals are missing ({', '.join(P.signal_label(k) or k for k in missing)})")
    if gaps:
        return "request_investigation", [f"Verify before acting: {'; '.join(gaps)}."]

    if scouting is not None and scouting.et_ratio is not None:
        what = (
            f"{scouting.pest or 'Pest'} at {_num(scouting.count)}{f' {scouting.unit}' if scouting.unit else ''} "
            f"vs threshold {_num(scouting.threshold)} ({scouting.et_ratio:.2f}× the economic threshold), "
            f"scouted {scouting.scouted_on.isoformat()}"
        )
        if scouting.et_ratio >= 1:
            return "approve", [f"{what}.", "Pest pressure is at or above the level where treatment pays off."]
        return "reject", [f"{what}.", "Below the economic threshold: keep monitoring rather than treat."]

    driver = P.primary_driver(snapshot)
    label = P.signal_label(driver) or "the main driver"
    if driver == "pest":
        return "request_investigation", [
            f"Pest is the main driver but there is no scouting in the last {SCOUTING_MAX_AGE_DAYS} days to confirm it."
        ]
    if snapshot.risk_level == RiskLevel.LOW:
        return "reject", ["Overall risk is low: routine monitoring is enough."]
    return "request_investigation", [
        f"{label} drives the risk, but there is no threshold measurement to confirm it; check in the field."
    ]


def _et_band(et: Optional[float]) -> str:
    if et is None:
        return "no recent scouting"
    if et < 1:
        return "pests below threshold"
    if et < 1.5:
        return "pests 1–1.5× threshold"
    return "pests ≥ 1.5× threshold"


def _profile(snapshot: Optional[RiskSnapshot], scouting: Optional[ScoutingEvidence]) -> Dict[str, Optional[str]]:
    return {
        "driver": P.primary_driver(snapshot) if snapshot else None,
        "band": _et_band(scouting.et_ratio if scouting else None),
        "level": snapshot.risk_level.value if snapshot and snapshot.risk_level else None,
    }


def _describe(profile: Dict[str, Optional[str]], keys: Tuple[str, ...]) -> str:
    parts = []
    if "driver" in keys:
        parts.append(f"main driver {P.signal_label(profile['driver']) or 'unknown'}")
    if "band" in keys:
        parts.append(profile["band"])
    if "level" in keys:
        parts.append(f"{(profile['level'] or 'unknown').lower()} risk")
    return ", ".join(parts)


def similar_cases(
    db: Session,
    profile: Dict[str, Optional[str]],
    exclude_review_id: Optional[int],
    evidence: Dict[Tuple[int, int], Dict[str, Any]],
) -> Optional[SimilarCases]:
    decisions = db.scalars(
        select(Decision).options(joinedload(Decision.snapshot)).order_by(Decision.decided_at.desc())
    ).all()
    peers = []
    for d in decisions:
        if exclude_review_id is not None and d.review_id == exclude_review_id:
            continue
        s = d.snapshot
        ref = d.action_date or _reference_date(s, d.decided_at.date() if d.decided_at else None)
        payload = evidence.get((d.field_id, s.season_year if s else (ref.year if ref else 0)), {})
        peers.append((d, _profile(s, latest_scouting(payload, ref))))

    for keys in (("driver", "band", "level"), ("driver", "band"), ("band",)):
        matched = [d for d, p in peers if all(p[k] == profile[k] for k in keys)]
        if len(matched) >= MIN_PEERS:
            outcomes = {v: 0 for v in OUTCOME_KEYS.values()}
            for d in matched:
                outcomes[OUTCOME_KEYS[d.decision_type]] += 1
            return SimilarCases(
                criteria=_describe(profile, keys),
                total=len(matched),
                outcomes=outcomes,
                approve_rate=round((outcomes["approved"] + outcomes["modified"]) / len(matched), 4),
                decision_ids=[d.id for d in matched[:5]],
            )
    return None


def _evidence_map(db: Session) -> Dict[Tuple[int, int], Dict[str, Any]]:
    return {(e.field_id, e.season_year): e.payload or {} for e in db.scalars(select(FieldEvidence))}


def for_review(db: Session, review: AgronomistReview) -> ReviewSuggestion:
    evidence = _evidence_map(db)
    s = review.snapshot
    ref = _reference_date(s, review.submitted_at.date() if review.submitted_at else None)
    season = s.season_year if s else (ref.year if ref else 0)
    scouting = latest_scouting(evidence.get((review.field_id, season), {}), ref)
    action, reasons = rule_suggestion(s, scouting)
    return ReviewSuggestion(
        action=action,
        reasons=reasons,
        scouting=scouting,
        similar=similar_cases(db, _profile(s, scouting), review.id, evidence),
        basis=BASIS,
    )
