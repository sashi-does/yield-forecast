from typing import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings

_settings = get_settings()

_engine_kwargs = {"pool_pre_ping": True}
if _settings.database_url.startswith("sqlite"):
    _engine_kwargs["connect_args"] = {"check_same_thread": False}
    if _settings.database_url in ("sqlite://", "sqlite:///:memory:"):
        # In-memory (tests): one shared connection, nothing written to disk.
        _engine_kwargs["poolclass"] = StaticPool
else:
    # Neon closes idle connections; recycle before its idle timeout.
    _engine_kwargs.update(
        pool_size=_settings.db_pool_size, max_overflow=_settings.db_max_overflow, pool_recycle=300
    )

engine = create_engine(_settings.database_url, **_engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    """Request-scoped session. Services commit their own unit of work; anything
    left uncommitted (e.g. after an error) is rolled back."""
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
