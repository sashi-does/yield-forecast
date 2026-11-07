from typing import List, Optional, Tuple

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session, aliased, joinedload, selectinload

from app.core.errors import NotFoundError
from app.models import (
    AgronomistReview,
    Alert,
    Decision,
    Field,
    FieldEvidence,
    Investigation,
    InvestigationEntry,
    RiskSnapshot,
)
from app.models.enums import AlertStatus, EntryKind, InvestigationStatus, ReviewStatus, RiskLevel
from app.schemas.common import Page
from app.schemas.risk import (
    FieldCounts,
    FieldDetail,
    FieldEvidenceOut,
    FieldFilterOptions,
    FieldListItem,
    FieldObservation,
    FieldProfile,
    TimelineEvent,
)
from app.services import presenters as P
from app.services.constants import CONFIDENCE_HIGH, CONFIDENCE_LOW

FieldRow = Tuple[Field, Optional[RiskSnapshot]]


def _sort_columns(snap):
    return {
        "field_code": Field.field_code,
        "crop_type": snap.crop_type,
        "season_year": snap.season_year,
        "status": Field.status,
        "region": Field.region,
        "acreage": Field.acreage,
        "risk": snap.overall_risk_score,
        "confidence": snap.confidence_score,
        "updated": snap.observed_at,
    }


def season_query(season: Optional[int] = None):
    """Fields paired with the snapshot that represents them for `season`.

    No season: each field's current (latest) snapshot. A season: each field's last
    pipeline week of that season — fields without data that season are excluded.
    Returns (statement selecting (Field, snapshot), snapshot entity for filters/sorting).
    """
    if season is None:
        stmt = select(Field, RiskSnapshot).outerjoin(RiskSnapshot, Field.latest_snapshot_id == RiskSnapshot.id)
        return stmt, RiskSnapshot
    last_week = (
        select(RiskSnapshot.field_id, func.max(RiskSnapshot.week_index).label("week"))
        .where(RiskSnapshot.season_year == season)
        .group_by(RiskSnapshot.field_id)
        .subquery()
    )
    snap = aliased(RiskSnapshot, name="season_snapshot")
    stmt = (
        select(Field, snap)
        .join(last_week, last_week.c.field_id == Field.id)
        .join(
            snap,
            and_(snap.field_id == Field.id, snap.season_year == season, snap.week_index == last_week.c.week),
        )
    )
    return stmt, snap


def apply_field_filters(
    stmt,
    snap=RiskSnapshot,
    search: Optional[str] = None,
    crop: Optional[str] = None,
    risk_level: Optional[RiskLevel] = None,
    confidence: Optional[str] = None,
    status: Optional[str] = None,
    region: Optional[str] = None,
):
    if search:
        like = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Field.field_code.ilike(like),
                Field.name.ilike(like),
                Field.region.ilike(like),
                Field.crop_variety.ilike(like),
            )
        )
    if crop:
        stmt = stmt.where(func.coalesce(snap.crop_type, Field.crop_type) == crop)
    if risk_level:
        stmt = stmt.where(snap.risk_level == risk_level)
    if confidence == "high":
        stmt = stmt.where(snap.confidence_score >= CONFIDENCE_HIGH)
    elif confidence == "medium":
        stmt = stmt.where(and_(snap.confidence_score >= CONFIDENCE_LOW, snap.confidence_score < CONFIDENCE_HIGH))
    elif confidence == "low":
        stmt = stmt.where(snap.confidence_score < CONFIDENCE_LOW)
    if status:
        stmt = stmt.where(Field.status == status)
    if region:
        stmt = stmt.where(Field.region == region)
    return stmt


def previous_snapshots(db: Session, fields: List[Field]):
    ids = [f.id for f in fields if f.latest_snapshot]
    if not ids:
        return {}
    candidates = db.scalars(
        select(RiskSnapshot).where(RiskSnapshot.field_id.in_(ids)).order_by(RiskSnapshot.week_index.desc())
    ).all()
    return P.previous_snapshot_map(candidates, fields)


def previous_in_season(db: Session, rows: List[FieldRow]) -> dict:
    """field_id -> the snapshot immediately before the row's snapshot, within the same season."""
    targets = {f.id: s for f, s in rows if s is not None}
    if not targets:
        return {}
    seasons = {s.season_year for s in targets.values()}
    out: dict = {}
    for s in db.scalars(
        select(RiskSnapshot).where(RiskSnapshot.field_id.in_(targets), RiskSnapshot.season_year.in_(seasons))
    ):
        t = targets[s.field_id]
        if s.season_year == t.season_year and s.week_index < t.week_index:
            cur = out.get(s.field_id)
            if cur is None or s.week_index > cur.week_index:
                out[s.field_id] = s
    return out


def to_items(db: Session, rows: List[FieldRow], cls=FieldListItem, extra=None) -> list:
    prev = previous_in_season(db, rows)
    return [
        P.field_item(f, prev.get(f.id), cls=cls, snapshot=s, **(extra(f, s) if extra else {}))
        for f, s in rows
    ]


def list_fields(
    db: Session,
    page: int,
    page_size: int,
    sort_by: str = "risk",
    sort_dir: str = "desc",
    season: Optional[int] = None,
    **filters,
) -> Page[FieldListItem]:
    base, snap = season_query(season)
    stmt = apply_field_filters(base, snap, **filters)
    total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    col = _sort_columns(snap).get(sort_by, snap.overall_risk_score)
    order = col.desc().nulls_last() if sort_dir == "desc" else col.asc().nulls_last()
    stmt = stmt.order_by(order, Field.field_code).offset((page - 1) * page_size).limit(page_size)
    rows = [(f, s) for f, s in db.execute(stmt).all()]
    return Page.build(to_items(db, rows), total, page, page_size)


def filter_options(db: Session) -> FieldFilterOptions:
    return FieldFilterOptions(
        crops=[c for c in db.scalars(select(Field.crop_type).distinct().order_by(Field.crop_type))],
        seasons=[
            s for s in db.scalars(select(RiskSnapshot.season_year).distinct().order_by(RiskSnapshot.season_year.desc()))
        ],
        regions=[r for r in db.scalars(select(Field.region).distinct().order_by(Field.region)) if r],
    )


def get_field(db: Session, field_code: str) -> Field:
    field = db.scalar(
        select(Field).where(Field.field_code == field_code).options(joinedload(Field.latest_snapshot))
    )
    if field is None:
        raise NotFoundError(f"Field {field_code} not found")
    return field


def season_snapshots(db: Session, field: Field, season: Optional[int] = None) -> List[RiskSnapshot]:
    return list(
        db.scalars(
            select(RiskSnapshot)
            .where(RiskSnapshot.field_id == field.id, RiskSnapshot.season_year == (season or field.season_year))
            .order_by(RiskSnapshot.week_index)
        )
    )


def active_investigation(db: Session, field_id: int) -> Optional[Investigation]:
    return db.scalar(
        select(Investigation)
        .where(Investigation.field_id == field_id, Investigation.status != InvestigationStatus.CLOSED)
        .order_by(Investigation.created_at.desc())
    )


def field_detail(db: Session, field_code: str, season: Optional[int] = None) -> FieldDetail:
    field = get_field(db, field_code)
    history = season_snapshots(db, field, season)
    if season and season != field.season_year:
        if not history:
            raise NotFoundError(f"No {season} data for field {field_code}")
        latest = history[-1]
    else:
        latest = field.latest_snapshot
    previous = history[-2] if len(history) >= 2 and latest and history[-1].id == latest.id else None

    observations = db.scalars(
        select(InvestigationEntry)
        .join(Investigation)
        .where(Investigation.field_id == field.id, InvestigationEntry.kind == EntryKind.OBSERVATION)
        .options(joinedload(InvestigationEntry.author))
        .order_by(InvestigationEntry.created_at.desc())
        .limit(10)
    ).all()

    def count(model, *where):
        return db.scalar(select(func.count(model.id)).where(*where)) or 0

    counts = FieldCounts(
        open_alerts=count(Alert, Alert.field_id == field.id, Alert.status != AlertStatus.RESOLVED),
        open_investigations=count(
            Investigation, Investigation.field_id == field.id, Investigation.status != InvestigationStatus.CLOSED
        ),
        pending_reviews=count(
            AgronomistReview, AgronomistReview.field_id == field.id, AgronomistReview.status != ReviewStatus.COMPLETED
        ),
        decisions=count(Decision, Decision.field_id == field.id),
    )
    active = active_investigation(db, field.id)
    base = P.field_item(field, previous, snapshot=latest)
    seasons = list(
        db.scalars(
            select(RiskSnapshot.season_year)
            .where(RiskSnapshot.field_id == field.id)
            .distinct()
            .order_by(RiskSnapshot.season_year.desc())
        )
    )
    return FieldDetail(
        **base.model_dump(),
        profile=FieldProfile(
            crop_variety=field.crop_variety,
            soil_type=field.soil_type,
            planting_date=field.planting_date,
            harvest_date=field.harvest_date,
            winter_severity=field.winter_severity,
            historical_yield_baseline=field.historical_yield_baseline,
            seasons=seasons,
        ),
        snapshot=P.snapshot_out(latest, field.field_code) if latest else None,
        signals=P.signal_readings(latest, previous),
        history=[P.history_point(s) for s in history],
        observations=[
            FieldObservation(
                id=o.id,
                investigation_id=o.investigation_id,
                content=o.content,
                author_name=o.author.full_name if o.author else None,
                created_at=o.created_at,
            )
            for o in observations
        ],
        counts=counts,
        recommended_action=P.recommended_action(latest),
        active_investigation_id=active.id if active else None,
    )


def field_evidence(db: Session, field_code: str, season: Optional[int] = None) -> FieldEvidenceOut:
    field = get_field(db, field_code)
    season = season or field.season_year
    row = db.scalar(
        select(FieldEvidence).where(FieldEvidence.field_id == field.id, FieldEvidence.season_year == season)
    )
    payload = row.payload if row else {}
    return FieldEvidenceOut(
        field_code=field.field_code,
        season_year=season,
        synced_at=row.synced_at if row else None,
        **payload,
    )


def field_timeline(db: Session, field_code: str, limit: int = 60, season: Optional[int] = None) -> List[TimelineEvent]:
    field = get_field(db, field_code)
    events: List[TimelineEvent] = []

    prev = None
    for s in season_snapshots(db, field, season):
        if prev is not None:
            delta = s.overall_risk_score - prev.overall_risk_score
            if s.risk_level != prev.risk_level:
                events.append(
                    TimelineEvent(
                        id=f"risk-{s.id}",
                        type="risk_change",
                        title=f"Risk level changed {prev.risk_level.value} → {s.risk_level.value}",
                        description=f"Week {s.week_index}: overall risk {round(s.overall_risk_score * 100)} "
                        f"({'+' if delta >= 0 else ''}{round(delta * 100)} pts)",
                        timestamp=s.observed_at,
                        risk_level=s.risk_level,
                        ref_id=s.id,
                    )
                )
            elif abs(delta) >= 0.1:
                events.append(
                    TimelineEvent(
                        id=f"risk-{s.id}",
                        type="risk_change",
                        title=f"Risk {'increased' if delta > 0 else 'decreased'} {abs(round(delta * 100))} pts",
                        description=f"Week {s.week_index}: overall risk {round(s.overall_risk_score * 100)}",
                        timestamp=s.observed_at,
                        risk_level=s.risk_level,
                        ref_id=s.id,
                    )
                )
        prev = s

    for a in db.scalars(select(Alert).where(Alert.field_id == field.id)):
        events.append(
            TimelineEvent(
                id=f"alert-{a.id}",
                type="alert",
                title=f"Alert: {a.alert_type.value.replace('_', ' ').capitalize()}",
                description=a.reason,
                timestamp=a.created_at,
                ref_id=a.id,
            )
        )

    investigations = db.scalars(
        select(Investigation)
        .where(Investigation.field_id == field.id)
        .options(selectinload(Investigation.entries).joinedload(InvestigationEntry.author), joinedload(Investigation.created_by))
    ).all()
    for i in investigations:
        events.append(
            TimelineEvent(
                id=f"inv-{i.id}",
                type="investigation",
                title=f"Investigation #{i.id} opened",
                description=i.reason,
                timestamp=i.created_at,
                actor=i.created_by.full_name if i.created_by else None,
                ref_id=i.id,
            )
        )
        for e in i.entries:
            if e.kind in (EntryKind.ESCALATION, EntryKind.ACTION, EntryKind.OBSERVATION):
                events.append(
                    TimelineEvent(
                        id=f"entry-{e.id}",
                        type="entry",
                        title=f"{e.kind.value.capitalize()} recorded",
                        description=e.content,
                        timestamp=e.created_at,
                        actor=e.author.full_name if e.author else None,
                        ref_id=i.id,
                    )
                )

    for r in db.scalars(
        select(AgronomistReview).where(AgronomistReview.field_id == field.id).options(joinedload(AgronomistReview.submitted_by))
    ):
        events.append(
            TimelineEvent(
                id=f"review-{r.id}",
                type="review",
                title="Sent to agronomist review",
                description=r.submission_notes,
                timestamp=r.submitted_at,
                actor=r.submitted_by.full_name if r.submitted_by else None,
                ref_id=r.id,
            )
        )

    for d in db.scalars(
        select(Decision).where(Decision.field_id == field.id).options(joinedload(Decision.decided_by))
    ):
        events.append(
            TimelineEvent(
                id=f"decision-{d.id}",
                type="decision",
                title=f"Decision: {d.decision_type.value.replace('_', ' ').capitalize()}",
                description=d.final_recommendation or d.reason,
                timestamp=d.decided_at,
                actor=d.decided_by.full_name if d.decided_by else None,
                ref_id=d.id,
            )
        )

    events.sort(key=lambda e: e.timestamp, reverse=True)
    return events[:limit]
