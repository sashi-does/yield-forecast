from functools import lru_cache
from typing import List

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, read exclusively from environment variables / .env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "AgriPulse API"
    environment: str = "development"

    # Deployment: the Helm chart sets CONTEXT (ingress sub-path, e.g. /my-release) and PORT.
    context_path: str = Field(
        "", validation_alias=AliasChoices("APP_CONTEXT_PATH", "CONTEXT_PATH", "CONTEXT")
    )
    port: int = Field(8000, alias="PORT")
    log_level: str = Field("INFO", alias="LOG_LEVEL")

    database_url: str = Field(..., alias="DATABASE_URL")
    db_pool_size: int = 5
    db_max_overflow: int = 5

    jwt_secret_key: str = Field(..., alias="JWT_SECRET_KEY", min_length=32)
    jwt_algorithm: str = Field("HS256", alias="JWT_ALGORITHM")
    jwt_access_token_expire_minutes: int = Field(60, alias="JWT_ACCESS_TOKEN_EXPIRE_MINUTES", gt=0)

    cors_origins: str = Field("http://localhost:5173,http://127.0.0.1:5173", alias="CORS_ORIGINS")
    allow_admin_self_registration: bool = Field(False, alias="ALLOW_ADMIN_SELF_REGISTRATION")

    # One-click demo accounts (one per role) on the login page. On by default;
    # set DEMO_LOGIN_ENABLED=false to switch them off.
    demo_login_enabled: bool = Field(True, alias="DEMO_LOGIN_ENABLED")
    demo_user_password: str = Field("Demo@2026", alias="DEMO_USER_PASSWORD")

    # Snowflake: source of truth for pipeline outputs (YIELD_FORECAST_DB.POD_VERTEX).
    snowflake_account: str = Field("", alias="SNOWFLAKE_ACCOUNT")
    snowflake_user: str = Field("", alias="SNOWFLAKE_USER")
    snowflake_password: str = Field("", alias="SNOWFLAKE_PASSWORD")
    snowflake_warehouse: str = Field("", alias="SNOWFLAKE_WAREHOUSE")
    snowflake_database: str = Field("YIELD_FORECAST_DB", alias="SNOWFLAKE_DATABASE")
    snowflake_schema: str = Field("POD_VERTEX", alias="SNOWFLAKE_SCHEMA")
    snowflake_role: str = Field("", alias="SNOWFLAKE_ROLE")

    # Background ticker that runs the admin-configured sync schedule (off in tests).
    sync_scheduler_enabled: bool = Field(True, alias="SYNC_SCHEDULER_ENABLED")
    sync_scheduler_tick_seconds: int = Field(60, alias="SYNC_SCHEDULER_TICK_SECONDS", gt=0)

    @property
    def snowflake_configured(self) -> bool:
        return bool(self.snowflake_account and self.snowflake_user and self.snowflake_password)

    def snowflake_env_summary(self) -> dict[str, str]:
        """What the server sees for each SNOWFLAKE_* variable, safe to log: the password is
        reduced to its length and other values are shortened to their first characters."""

        def show(value: str, secret: bool = False) -> str:
            if not value:
                return "NOT SET"
            if secret:
                return f"set ({len(value)} chars)"
            return value if len(value) <= 6 else f"{value[:4]}… ({len(value)} chars)"

        return {
            "SNOWFLAKE_ACCOUNT": show(self.snowflake_account),
            "SNOWFLAKE_USER": show(self.snowflake_user),
            "SNOWFLAKE_PASSWORD": show(self.snowflake_password, secret=True),
            "SNOWFLAKE_WAREHOUSE": show(self.snowflake_warehouse),
            "SNOWFLAKE_DATABASE": show(self.snowflake_database),
            "SNOWFLAKE_SCHEMA": show(self.snowflake_schema),
            "SNOWFLAKE_ROLE": show(self.snowflake_role),
        }

    @field_validator("*", mode="before")
    @classmethod
    def strip_wrapping_quotes(cls, value):
        # The CVM deploy writes Vault secrets to an env-file as KEY="value"; docker keeps the quotes.
        if isinstance(value, str):
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                value = value[1:-1]
        return value

    @field_validator("database_url")
    @classmethod
    def normalise_database_url(cls, value: str) -> str:
        # Neon hands out postgres:// or postgresql:// URLs; pin SQLAlchemy to psycopg v3.
        for prefix in ("postgres://", "postgresql://"):
            if value.startswith(prefix):
                return "postgresql+psycopg://" + value[len(prefix):]
        return value

    @field_validator("context_path")
    @classmethod
    def normalise_context_path(cls, value: str) -> str:
        value = (value or "").strip().rstrip("/")
        if value and not value.startswith("/"):
            value = "/" + value
        return value

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
