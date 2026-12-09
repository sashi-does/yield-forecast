"""Apply migrations and pull the latest pipeline outputs from Snowflake.

python -m app.sync              # migrate + sync
python -m app.sync --migrate-only
"""

import argparse
import sys
from pathlib import Path

from alembic import command
from alembic.config import Config

from app.db.session import SessionLocal

BACKEND_DIR = Path(__file__).resolve().parents[1]


def migrate() -> None:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    command.upgrade(cfg, "head")


def main() -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument(
        "--migrate-only", action="store_true", help="apply migrations without syncing"
    )
    args = parser.parse_args()

    migrate()
    if args.migrate_only:
        return 0

    from app.services.snowflake_sync import run_sync

    db = SessionLocal()
    try:
        run = run_sync(db)
    except Exception as exc:
        print(f"Snowflake sync failed: {exc}", file=sys.stderr)
        return 1
    finally:
        db.close()
    print(
        f"Snowflake sync #{run.id} finished in {(run.finished_at - run.started_at).total_seconds():.1f}s"
    )
    for key, value in run.stats.items():
        print(f"  {key:<24} {value}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
