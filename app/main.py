import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api.router import api_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.db.session import engine
from app.services import sync_scheduler

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
settings = get_settings()

# Everything is served under the deployment context path ("" locally, e.g. "/my-release" on k8s).
prefix = settings.context_path


@asynccontextmanager
async def lifespan(_: FastAPI):
    logger.info(
        "Snowflake %s: %s",
        "configured" if settings.snowflake_configured else "NOT configured",
        settings.snowflake_env_summary(),
    )
    sync_scheduler.start()
    yield
    sync_scheduler.stop()


app = FastAPI(
    lifespan=lifespan,
    title=settings.app_name,
    version="1.0.0",
    docs_url=f"{prefix}/api/docs",
    openapi_url=f"{prefix}/api/openapi.json",
    redoc_url=None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list if settings.cors_origin_list else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
register_exception_handlers(app)
app.include_router(api_router, prefix=prefix)


@app.get(f"{prefix}/api/health", tags=["health"])
def health():
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok"}


# Orchestrator probes (same paths as the service template).
@app.get(f"{prefix}/health", tags=["health"])
@app.get(f"{prefix}/health/healthz", tags=["health"])
@app.get(f"{prefix}/health/healthz/", include_in_schema=False)
def healthz():
    return {"status": "ok"}


@app.get(f"{prefix}/health/readyz", tags=["health"])
@app.get(f"{prefix}/health/readyz/", include_in_schema=False)
def readyz():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception:
        logger.exception("Database readiness check failed")
        return JSONResponse({"status": "not ready"}, status_code=503)
    return {"status": "ready"}
