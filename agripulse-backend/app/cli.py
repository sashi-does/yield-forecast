from __future__ import annotations

import os
import subprocess

import uvicorn

from .core.config import get_settings


def serve() -> None:
    """Run the API (Uvicorn, no reload).

    Intended for `uv run api`.
    For real production, prefer Gunicorn + UvicornWorker (see `gunicorn()` and Dockerfile).
    """

    settings = get_settings()
    uvicorn.run(
        "app.main:app",
        host=os.getenv("HOST", "0.0.0.0"),
        port=settings.port,
        log_level=(settings.log_level or "info").lower(),
        proxy_headers=True,
    )


def dev() -> None:
    """Run the API with auto-reload for local development (uv run api-dev)."""

    settings = get_settings()
    uvicorn.run(
        "app.main:app",
        host=os.getenv("HOST", "0.0.0.0"),
        port=settings.port,
        log_level=(settings.log_level or "info").lower(),
        reload=True,
        proxy_headers=True,
    )


def gunicorn() -> None:
    """Run the API using Gunicorn + UvicornWorker (production-style local run).

    Intended for `uv run api-gunicorn`.
    """

    settings = get_settings()
    workers = os.getenv("WEB_CONCURRENCY", "2")
    timeout = os.getenv("GUNICORN_TIMEOUT", "60")
    bind = f"0.0.0.0:{settings.port}"

    cmd = [
        "gunicorn",
        "-k",
        "uvicorn.workers.UvicornWorker",
        "app.main:app",
        "--bind",
        bind,
        "--workers",
        str(workers),
        "--timeout",
        str(timeout),
        "--access-logfile",
        "-",
        "--error-logfile",
        "-",
        "--log-level",
        (settings.log_level or "info").lower(),
    ]
    raise SystemExit(subprocess.call(cmd))
