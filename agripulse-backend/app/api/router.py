from fastapi import APIRouter

from app.api.routes import (
    alerts,
    auth,
    dashboard,
    decisions,
    fields,
    investigations,
    reviews,
    settings,
    sync,
    users,
)

api_router = APIRouter(prefix="/api")
for module in (auth, users, dashboard, fields, alerts, investigations, reviews, decisions, settings, sync):
    api_router.include_router(module.router)
