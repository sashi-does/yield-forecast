"""Thin read-only client for the pipeline's Snowflake schema (YIELD_FORECAST_DB.POD_VERTEX).

The connector is imported lazily so the API (and the test-suite) runs without it
when Snowflake isn't configured.
"""

from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from typing import Any

from app.core.config import get_settings
from app.core.errors import AppError


class SnowflakeUnavailable(AppError):
    status_code = 503
    code = "snowflake_unavailable"


@contextmanager
def connect() -> Iterator[Any]:
    settings = get_settings()
    if not settings.snowflake_configured:
        raise SnowflakeUnavailable(
            "Snowflake is not configured (set SNOWFLAKE_ACCOUNT, SNOWFLAKE_USER and SNOWFLAKE_PASSWORD)"
        )
    try:
        import truststore
        truststore.inject_into_ssl()
    except Exception:
        pass

    try:
        import snowflake.connector
    except ImportError as exc:  # pragma: no cover
        raise SnowflakeUnavailable("snowflake-connector-python is not installed") from exc

    # Normalize account locator (Snowflake TLS standard uses hyphens)
    account = settings.snowflake_account.strip().lower().replace("_", "-")

    kwargs = dict(
        account=account,
        user=settings.snowflake_user,
        password=settings.snowflake_password,
        warehouse=settings.snowflake_warehouse or None,
        database=settings.snowflake_database,
        schema=settings.snowflake_schema,
        role=settings.snowflake_role or None,
        login_timeout=30,
        network_timeout=120,
        client_session_keep_alive=False,
        ocsp_response_check=False,
        insecure_mode=True,
    )
    try:
        conn = snowflake.connector.connect(**{k: v for k, v in kwargs.items() if v is not None})
    except Exception as exc:
        raise SnowflakeUnavailable(f"Could not connect to Snowflake: {exc}") from exc
    try:
        yield conn
    finally:
        conn.close()


def fetch(conn: Any, sql: str, params: Sequence[Any] | None = None) -> list[dict[str, Any]]:
    """Run a query and return rows as dicts keyed by UPPER_CASE column name."""
    cur = conn.cursor()
    try:
        cur.execute(sql, params)
        cols = [d[0].upper() for d in cur.description]
        return [dict(zip(cols, row, strict=False)) for row in cur.fetchall()]
    finally:
        cur.close()
