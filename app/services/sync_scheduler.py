"""Recurring Snowflake sync.

Admins store the schedule (on/off, interval, next run) in the single ``sync_schedule`` row.
Every API worker runs a small ticker thread; when the schedule is due, a worker claims it with a
conditional UPDATE on ``next_run_at`` so exactly one worker (across processes and replicas) runs
each scheduled sync.
"""

import logging
import threading
from datetime import datetime, timedelta

from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import AppError
from app.db.base import utcnow
from app.db.session import SessionLocal
from app.models import SyncSchedule, User
from app.services import snowflake_sync

logger = logging.getLogger(__name__)

SCHEDULE_ID = 1
# Hourly up to weekly.
INTERVAL_HOURS = (1, 3, 6, 12, 24, 168)


def get_schedule(db: Session) -> SyncSchedule:
    schedule = db.get(SyncSchedule, SCHEDULE_ID)
    if schedule is None:
        schedule = SyncSchedule(id=SCHEDULE_ID, enabled=False, interval_hours=24)
        db.add(schedule)
        try:
            db.commit()
        except IntegrityError:  # another request created it first
            db.rollback()
            schedule = db.get(SyncSchedule, SCHEDULE_ID)
    return schedule


def _advance(start: datetime, interval_hours: int, now: datetime) -> datetime:
    """The first time on the start + k*interval grid that is after ``now``."""
    step = timedelta(hours=interval_hours)
    if start > now:
        return start
    return start + step * ((now - start) // step + 1)


def update_schedule(
    db: Session,
    user: User,
    *,
    enabled: bool,
    interval_hours: int,
    next_run_at: datetime | None = None,
) -> SyncSchedule:
    if interval_hours not in INTERVAL_HOURS:
        raise AppError(
            f"interval_hours must be one of {', '.join(map(str, INTERVAL_HOURS))}",
            code="invalid_interval",
        )
    schedule = get_schedule(db)
    now = utcnow()
    schedule.enabled = enabled
    schedule.interval_hours = interval_hours
    if enabled:
        start = next_run_at or now + timedelta(hours=interval_hours)
        schedule.next_run_at = _advance(start, interval_hours, now)
    else:
        schedule.next_run_at = None
    schedule.updated_by_id = user.id
    db.commit()
    db.refresh(schedule)
    return schedule


def claim_due_run(db: Session, now: datetime) -> bool:
    """Move the due schedule to its next slot; True only for the worker whose UPDATE won."""
    schedule = db.get(SyncSchedule, SCHEDULE_ID)
    if not schedule or not schedule.enabled or not schedule.next_run_at or schedule.next_run_at > now:
        return False
    due = schedule.next_run_at
    result = db.execute(
        update(SyncSchedule)
        .where(
            SyncSchedule.id == SCHEDULE_ID,
            SyncSchedule.enabled.is_(True),
            SyncSchedule.next_run_at == due,
        )
        .values(
            next_run_at=_advance(due, schedule.interval_hours, now),
            updated_at=schedule.updated_at,  # a claim isn't an admin edit
        )
        .execution_options(synchronize_session=False)
    )
    db.commit()
    return result.rowcount == 1


def tick(now: datetime | None = None) -> int | None:
    """Run the scheduled sync if it is due. Returns the SyncRun id when one was started."""
    db = SessionLocal()
    try:
        if not claim_due_run(db, now or utcnow()):
            return None
        try:
            run = snowflake_sync.start_run(db, trigger="scheduled")
        except AppError as exc:  # already running / Snowflake not configured
            logger.warning("Skipping scheduled Snowflake sync: %s", exc)
            return None
        logger.info("Starting scheduled Snowflake sync %s", run.id)
        try:
            snowflake_sync.run_sync(db, run=run)
        except Exception:  # failure is recorded on the run itself
            logger.exception("Scheduled Snowflake sync %s failed", run.id)
        return run.id
    except Exception:
        logger.exception("Sync scheduler tick failed")
        return None
    finally:
        db.close()


_stop = threading.Event()
_thread: threading.Thread | None = None


def _loop(interval: int) -> None:
    while not _stop.wait(interval):
        tick()


def start() -> None:
    global _thread
    settings = get_settings()
    if not settings.sync_scheduler_enabled or (_thread and _thread.is_alive()):
        return
    _stop.clear()
    _thread = threading.Thread(
        target=_loop, args=(settings.sync_scheduler_tick_seconds,), name="sync-scheduler", daemon=True
    )
    _thread.start()
    logger.info("Sync scheduler started (checks every %ss)", settings.sync_scheduler_tick_seconds)


def stop() -> None:
    _stop.set()
