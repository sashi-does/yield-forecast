from typing import Optional

from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models import AgronomistReview, Alert, Field, Investigation, RiskSnapshot, User
from app.models.enums import AlertStatus, InvestigationStatus, ReviewStatus, RiskLevel
from app.schemas.dashboard import (
    DashboardOut,
    DashboardSummary,
    DataHealthItem,
    DistributionItem,
    NavCounts,
    TrendPoint,
)
from app.schemas.risk import FieldPriorityItem
from app.services import alert_service
from app.services import presenters as P
from app.services.constants import CONFIDENCE_LOW, SIGNALS
from app.services.field_service import season_query, to_items


def _default_season(db: Session, user: User) -> Optional[int]:
    pref = user.settings.dashboard_default_season if user.settings else None
    if pref:
        return pref
    return db.scalar(select(func.max(Field.season_year)))


def dashboard(db: Session, user: User, season_year: Optional[int] = None) -> DashboardOut:
    season = season_year or _default_season(db, user)
    priority_count = user.settings.dashboard_priority_count if user.settings else 6

    # Each field as it stood at the end of the selected season (its last pipeline week).
    stmt, _ = season_query(season)
    rows = [(f, snap) for f, snap in db.execute(stmt.order_by(Field.field_code)).all()]
    fields = [f for f, _ in rows]
    snap_of = {f.id: snap for f, snap in rows}
    scored = [f for f in fields if snap_of[f.id] is not None]
    by_level = {lvl: 0 for lvl in RiskLevel}
    for f in scored:
        by_level[snap_of[f.id].risk_level] += 1

    # Workflow items belong to the season of the risk state they were raised against.
    pending_reviews = db.scalar(
        select(func.count(AgronomistReview.id))
        .join(RiskSnapshot, AgronomistReview.snapshot_id == RiskSnapshot.id)
        .where(AgronomistReview.status != ReviewStatus.COMPLETED, RiskSnapshot.season_year == season)
    )
    open_alerts = db.scalar(
        select(func.count(Alert.id))
        .join(RiskSnapshot, Alert.snapshot_id == RiskSnapshot.id)
        .where(Alert.status != AlertStatus.RESOLVED, RiskSnapshot.season_year == season)
    )

    def avg(values):
        values = list(values)
        return round(sum(values) / len(values), 4) if values else None

    summary = DashboardSummary(
        total_fields=len(fields),
        high_risk=by_level[RiskLevel.HIGH],
        medium_risk=by_level[RiskLevel.MEDIUM],
        low_risk=by_level[RiskLevel.LOW],
        unscored=len(fields) - len(scored),
        pending_reviews=pending_reviews or 0,
        open_alerts=open_alerts or 0,
        avg_confidence=avg(snap_of[f.id].confidence_score for f in scored),
        avg_risk=avg(snap_of[f.id].overall_risk_score for f in scored),
    )

    trend_rows = db.execute(
        select(
            RiskSnapshot.week_index,
            func.avg(RiskSnapshot.overall_risk_score),
            func.avg(RiskSnapshot.confidence_score),
            func.sum(case((RiskSnapshot.risk_level == RiskLevel.HIGH, 1), else_=0)),
            func.sum(case((RiskSnapshot.risk_level == RiskLevel.MEDIUM, 1), else_=0)),
            func.sum(case((RiskSnapshot.risk_level == RiskLevel.LOW, 1), else_=0)),
        )
        .where(RiskSnapshot.season_year == season)
        .group_by(RiskSnapshot.week_index)
        .order_by(RiskSnapshot.week_index)
    ).all()
    trend = [
        TrendPoint(
            week_index=w,
            avg_risk=round(float(r), 4),
            avg_confidence=round(float(c), 4),
            high=int(h or 0),
            medium=int(m or 0),
            low=int(lo or 0),
        )
        for w, r, c, h, m, lo in trend_rows
    ]

    items = {i.id: i for i in to_items(db, rows)}

    def pick(pred, key, n=5, reverse=True):
        chosen = sorted((f for f in scored if pred(f)), key=key, reverse=reverse)[:n]
        return [items[f.id] for f in chosen]

    risk_key = lambda f: snap_of[f.id].overall_risk_score  # noqa: E731

    priority = sorted(scored, key=risk_key, reverse=True)[:priority_count]
    priority_items = [
        FieldPriorityItem(**items[f.id].model_dump(), recommended_action=P.recommended_action(snap_of[f.id]))
        for f in priority
    ]

    attention = pick(
        lambda f: snap_of[f.id].risk_level == RiskLevel.HIGH
        or ((items[f.id].risk.risk_delta or 0) >= 0.1),
        key=lambda f: (items[f.id].risk.risk_delta or 0),
    )
    recent = pick(lambda f: True, key=lambda f: (snap_of[f.id].observed_at, f.field_code))
    low_conf = pick(
        lambda f: snap_of[f.id].confidence_score < CONFIDENCE_LOW or bool(P.missing_signals(snap_of[f.id])),
        key=lambda f: snap_of[f.id].confidence_score,
        reverse=False,
    )

    recent_alerts = alert_service.list_alerts(db, 1, 4, open_only=True, sort_by="created", sort_dir="desc").items

    health = []
    for d in SIGNALS:
        if not scored:
            availability = 0.0
        else:
            present = sum(1 for f in scored if d.key not in P.missing_signals(snap_of[f.id]))
            availability = present / len(scored)
        status = "connected" if availability >= 0.9 else "degraded" if availability >= 0.5 else "offline"
        health.append(DataHealthItem(key=d.key, label=d.label, availability=round(availability, 4), status=status))

    last_updated = max((snap_of[f.id].ingested_at for f in scored), default=None)
    latest_week = max((snap_of[f.id].week_index for f in scored), default=None)

    return DashboardOut(
        season_year=season,
        latest_week=latest_week,
        last_updated=last_updated,
        summary=summary,
        distribution=[DistributionItem(risk_level=l, count=by_level[l]) for l in (RiskLevel.HIGH, RiskLevel.MEDIUM, RiskLevel.LOW)],
        trend=trend,
        priority_fields=priority_items,
        attention_fields=attention,
        recently_updated=recent,
        low_confidence_fields=low_conf,
        recent_alerts=recent_alerts,
        data_health=health,
    )


def nav_counts(db: Session) -> NavCounts:
    def count(stmt):
        return db.scalar(stmt) or 0

    return NavCounts(
        new_alerts=count(select(func.count(Alert.id)).where(Alert.status == AlertStatus.NEW)),
        open_alerts=count(select(func.count(Alert.id)).where(Alert.status != AlertStatus.RESOLVED)),
        pending_reviews=count(
            select(func.count(AgronomistReview.id)).where(AgronomistReview.status != ReviewStatus.COMPLETED)
        ),
        open_investigations=count(
            select(func.count(Investigation.id)).where(
                or_(Investigation.status == InvestigationStatus.OPEN, Investigation.status == InvestigationStatus.ESCALATED)
            )
        ),
    )
