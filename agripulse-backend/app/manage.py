from __future__ import annotations

import argparse
import os
import subprocess
import sys
from typing import Sequence

import uvicorn

from .core.config import get_settings


def _run(cmd: Sequence[str]) -> int:
    """Run a command using the current environment.

    We prefer subprocess over importing tools directly so that versioning stays
    controlled by uv's environment.
    """
    return subprocess.call(list(cmd))


def cmd_serve(_: argparse.Namespace) -> None:
    settings = get_settings()
    uvicorn.run(
        "app.main:app",
        host=os.getenv("HOST", "0.0.0.0"),
        port=settings.port,
        log_level=(settings.log_level or "info").lower(),
        proxy_headers=True,
    )


def cmd_dev(_: argparse.Namespace) -> None:
    settings = get_settings()
    uvicorn.run(
        "app.main:app",
        host=os.getenv("HOST", "0.0.0.0"),
        port=settings.port,
        log_level=(settings.log_level or "info").lower(),
        reload=True,
        proxy_headers=True,
    )


def _gunicorn_cmd(port: int, log_level: str) -> list[str]:
    workers = os.getenv("WEB_CONCURRENCY", "2")
    timeout = os.getenv("GUNICORN_TIMEOUT", "60")
    bind = f"0.0.0.0:{port}"
    return [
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
        (log_level or "info").lower(),
    ]


def cmd_gunicorn(_: argparse.Namespace) -> None:
    settings = get_settings()
    raise SystemExit(_run(_gunicorn_cmd(settings.port, settings.log_level)))


def cmd_lint(_: argparse.Namespace) -> None:
    raise SystemExit(_run(["ruff", "check", "."]))


def cmd_format(_: argparse.Namespace) -> None:
    raise SystemExit(_run(["ruff", "format", "."]))


def cmd_format_check(_: argparse.Namespace) -> None:
    raise SystemExit(_run(["ruff", "format", "--check", "."]))


def cmd_test(args: argparse.Namespace) -> None:
    base = ["pytest"]
    if args.cov:
        base += ["--cov", "--cov-report", "xml:coverage.xml", "--cov-report", "html:coverage_report"]
    if args.junit:
        base += ["--junitxml", "testreport.xml"]
    raise SystemExit(_run(base))


def cmd_security(_: argparse.Namespace) -> None:
    # Keep these optional in CI depending on your policy/network access.
    # bandit: static security checks
    # pip-audit: dependency vulnerability checks
    code = 0
    code |= _run(["bandit", "-q", "-r", "app"])
    code |= _run(["pip-audit"])
    raise SystemExit(code)


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="manage", description="Project management CLI (uv-friendly).")
    sub = p.add_subparsers(dest="command", required=True)

    s = sub.add_parser("serve", help="Run the API (no reload).")
    s.set_defaults(func=cmd_serve)

    d = sub.add_parser("dev", help="Run the API with auto-reload.")
    d.set_defaults(func=cmd_dev)

    g = sub.add_parser("gunicorn", help="Run the API with Gunicorn + UvicornWorker.")
    g.set_defaults(func=cmd_gunicorn)

    l = sub.add_parser("lint", help="Run Ruff lints.")
    l.set_defaults(func=cmd_lint)

    f = sub.add_parser("format", help="Auto-format using Ruff formatter.")
    f.set_defaults(func=cmd_format)

    fc = sub.add_parser("format-check", help="Check formatting without changing files.")
    fc.set_defaults(func=cmd_format_check)

    t = sub.add_parser("test", help="Run tests.")
    t.add_argument("--cov", action="store_true", help="Enable coverage reports (xml + html).")
    t.add_argument("--junit", action="store_true", help="Enable JUnit report (testreport.xml).")
    t.set_defaults(func=cmd_test)

    sec = sub.add_parser("security", help="Run bandit + pip-audit (may require network access).")
    sec.set_defaults(func=cmd_security)

    return p


def main(argv: list[str] | None = None) -> None:
    parser = build_parser()
    args = parser.parse_args(argv)
    args.func(args)


if __name__ == "__main__":
    main()
