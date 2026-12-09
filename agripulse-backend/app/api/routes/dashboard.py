from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import User
from app.schemas.dashboard import DashboardOut, NavCounts
from app.services import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("", response_model=DashboardOut)
def get_dashboard(
    season_year: Optional[int] = Query(None, ge=1990, le=2100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return dashboard_service.dashboard(db, user, season_year)


@router.get("/counts", response_model=NavCounts)
def get_counts(_: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return dashboard_service.nav_counts(db)
