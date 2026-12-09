import logging

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_admin
from app.core.config import get_settings
from app.db.session import SessionLocal, get_db
from app.models import SyncRun, SyncSchedule, User
from app.models.enums import UserRole
from app.schemas.workflow import SyncRunOut, SyncScheduleIn, SyncScheduleOut, SyncStatus
from app.services import snowflake_sync, sync_scheduler

router = APIRouter(prefix="/sync", tags=["sync"])
logger = logging.getLogger(__name__)


def _out(run: SyncRun) -> SyncRunOut:
    return SyncRunOut(
        id=run.id,
        status=run.status,
        started_at=run.started_at,
        finished_at=run.finished_at,
        triggered_by=run.triggered_by.full_name if run.triggered_by else None,
        stats=run.stats or {},
        error=run.error,
        trigger=run.trigger,
    )


def _schedule_out(schedule: SyncSchedule) -> SyncScheduleOut:
    return SyncScheduleOut(
        enabled=schedule.enabled,
        interval_hours=schedule.interval_hours,
        next_run_at=schedule.next_run_at,
        updated_at=schedule.updated_at,
        updated_by=schedule.updated_by.full_name if schedule.updated_by else None,
        interval_options=list(sync_scheduler.INTERVAL_HOURS),
    )


@router.get("/status", response_model=SyncStatus)
def sync_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    settings = get_settings()
    last = snowflake_sync.latest_run(db)
    ok = snowflake_sync.latest_successful_run(db)
    return SyncStatus(
        configured=settings.snowflake_configured,
        source=f"{settings.snowflake_database}.{settings.snowflake_schema}",
        last_run=_out(last) if last else None,
        last_success_at=ok.finished_at if ok else None,
        env=settings.snowflake_env_summary() if user.role == UserRole.ADMIN else None,
    )


@router.get("/runs", response_model=list[SyncRunOut])
def sync_runs(
    limit: int = Query(20, ge=1, le=100),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Most recent Snowflake sync runs, newest first (admin only)."""
    return [_out(run) for run in snowflake_sync.recent_runs(db, limit)]


def _run_in_background(run_id: int) -> None:
    db = SessionLocal()
    try:
        snowflake_sync.run_sync(db, run=db.get(SyncRun, run_id))
    except Exception:  # failure is recorded on the run itself
        logger.exception("Background Snowflake sync failed")
    finally:
        db.close()


@router.post("", response_model=SyncRunOut, status_code=status.HTTP_202_ACCEPTED)
def start_sync(
    background: BackgroundTasks, admin: User = Depends(require_admin), db: Session = Depends(get_db)
):
    """Pull the latest pipeline outputs from Snowflake (admin only). Runs in the background."""
    run = snowflake_sync.start_run(db, admin)
    background.add_task(_run_in_background, run.id)
    return _out(run)


@router.get("/schedule", response_model=SyncScheduleOut)
def get_schedule(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    return _schedule_out(sync_scheduler.get_schedule(db))


@router.put("/schedule", response_model=SyncScheduleOut)
def update_schedule(
    payload: SyncScheduleIn, admin: User = Depends(require_admin), db: Session = Depends(get_db)
):
    """Turn the recurring sync on/off, set how often it runs and when the next run is (admin only)."""
    schedule = sync_scheduler.update_schedule(
        db,
        admin,
        enabled=payload.enabled,
        interval_hours=payload.interval_hours,
        next_run_at=payload.next_run_at,
    )
    return _schedule_out(schedule)
