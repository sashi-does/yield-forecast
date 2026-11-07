# AgriPulse API — Field Risk & Yield Intelligence

FastAPI backend for AgriPulse. It stores field-level risk outputs from the risk pipeline and runs the
workflow **Dashboard → high-risk field → investigate → Agronomist Review → decision → Decision History**.

FastAPI · SQLAlchemy 2 · Pydantic 2 · Alembic · PyJWT · Argon2 · PostgreSQL (NeonDB) · Python 3.12 · uv

## Run locally

```bash
uv sync                          # creates .venv with runtime + dev dependencies
cp .env.example .env             # fill in DATABASE_URL (Neon), JWT_SECRET_KEY and SNOWFLAKE_*
uv run sync                      # apply migrations + pull pipeline data from Snowflake
uv run api-dev                   # http://localhost:8000 (auto-reload)
```

API docs: http://localhost:8000/api/docs · Tests: `uv run pytest` (in-memory SQLite, no network)

Other entry points: `uv run api` (no reload), `uv run api-gunicorn` (production-style),
`uv run sync --migrate-only`, `uv run manage lint|format|test|security`.

There are no demo accounts. Register through the UI; the **first** account may choose the Admin role,
after that Admin can only be granted by an existing administrator. Passwords are only ever changed by
their owner (Settings → Security).

## Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | **Required.** Neon connection string (`postgres://` / `postgresql://` accepted; normalised to psycopg 3) |
| `JWT_SECRET_KEY` | **Required.** ≥ 32 chars. `python -c "import secrets; print(secrets.token_urlsafe(64))"` |
| `JWT_ALGORITHM` | default `HS256` |
| `JWT_ACCESS_TOKEN_EXPIRE_MINUTES` | default `60` |
| `CORS_ORIGINS` | comma-separated browser origins (the frontend's URL) |
| `ALLOW_ADMIN_SELF_REGISTRATION` | only the first user may self-register as Admin unless `true` |
| `SNOWFLAKE_ACCOUNT` / `SNOWFLAKE_USER` / `SNOWFLAKE_PASSWORD` | Snowflake credentials (password may be a programmatic access token) |
| `SNOWFLAKE_WAREHOUSE` / `SNOWFLAKE_DATABASE` / `SNOWFLAKE_SCHEMA` / `SNOWFLAKE_ROLE` | defaults `YIELD_FORECAST_DB` / `POD_VERTEX` |
| `ENVIRONMENT` | `development` / `production` |
| `CONTEXT` | URL sub-path the service is served under (set by the Helm chart; empty locally) |
| `PORT` | listen port (set by the Helm chart / Dockerfile; default `8000`) |

## Endpoints & deployment

All routes are served under `CONTEXT` (e.g. `/<release>/api/...`):

- `/api/...` — application API (`/api/docs` for OpenAPI UI)
- `/api/health` — API + database check
- `/health/healthz` — liveness, `/health/readyz` — readiness (checks the database)

The Docker image (see `Dockerfile`) installs dependencies from `uv.lock` and runs
`gunicorn app.main:app`. Only `app/` is copied into the image, so run migrations
(`uv run alembic upgrade head`) against the target database before deploying a schema change.
`DATABASE_URL`, `JWT_SECRET_KEY` and the `SNOWFLAKE_*` variables must be provided to the container
(e.g. Helm `extraEnv` / Vault). The image is Debian-slim because the Snowflake connector has no musl wheels.

## Data source: Snowflake

All pipeline data comes from Snowflake `YIELD_FORECAST_DB.POD_VERTEX` and is copied into the
application database by `app/services/snowflake_sync.py` — via `uv run sync`, or `POST /api/sync`
(Admin, runs in the background; `GET /api/sync/status` reports the last run).

| Snowflake table | Used for |
|---|---|
| `FIELD_RISK_CONFIDENCE_SCORECARD_PB` | weekly risk per field: 5 signal scores + statuses, overall score/bounds, risk & confidence level, dominant driver, pest, disease (scaled 0–100 → 0–1) |
| `FIELD_SEASON_CONTEXT` | farm, county/state, acreage, variety, soil, planting/harvest dates |
| `CLEANED_FIELDS` | historical average yield baseline (fallback metadata) |
| `CLEANED_INTERVENTION_ACTIONS` | Decision History: approved / rejected agronomist interventions, outcome, override |
| `CLEANED_PEST_SCOUTING_OBSERVATIONS` · `CLEANED_SATELLITE_NDVI_READINGS` · `CLEANED_WEEKLY_WEATHER` · `DISEASE_RISK_SCORES` | Field Investigation evidence |
| `CLEANED_HISTORICAL_YIELD` · `YIELD_FORECAST_RESULT` · `SEASON_INTELLIGENCE_STATE` | yield history, latest yield forecast, season deviation state |

`FIELD_RISK_CONFIDENCE_ASSESSMENT` is deliberately not used: it has rows with an empty `FIELD_ID` and
`UNKNOWN` crop; the scorecard carries the same signals with statuses and dates. Scorecard rows with
`RISK_LEVEL = INSUFFICIENT_DATA` are kept, flagged `insufficient_data`, and placed by the scorecard's own
bands (LOW < 25 ≤ MODERATE < 50 ≤ HIGH). Pending/unanswered interventions are not imported as decisions.

The sync is idempotent (upserts by field × season × week and by `ACTION_ID`). Alerts are evaluated only
for each field's current season. Risk data can also still be pushed with
`POST /api/fields/risk-snapshots` (Admin). **No risk formulas live in the app.**

## Workflow rules (backend-enforced)

- **Investigation** `open → escalated → sent_for_review → closed`. A field has at most one active
  investigation. Sending for review requires a recommended action. Escalating raises a *Review required* alert.
- **Review** `pending → in_review → completed`. Only Agronomist and Admin users can start or decide a
  review (Field Managers get HTTP 403).
- **Decision:** *approve/modify* closes the investigation, resolves linked alerts, marks the field
  *Action planned* and supersedes earlier active decisions; *reject* closes the investigation and returns
  the field to monitoring; *request further investigation* reopens it. Approved or modified decisions can
  later be marked *implemented*.
- **Auth:** JWT access tokens carry `sub`, `role`, `jti`, `iat`, `exp`. Logout revokes the `jti`;
  changing the password invalidates every older token. `POST /api/auth/refresh` swaps a valid token for
  a new one (the UI does this while you are active, so sessions don't lapse mid-work). Failed logins
  say whether the email is unknown (`account_not_found`) or the password is wrong (`wrong_password`).

## Project layout

```text
app/
  core/        config (env only), security (JWT, Argon2), error handlers
  db/          engine/session, Base, UTC-safe DateTime type
  models/      users, fields, risk_snapshots, field_evidence, alerts, investigations, reviews, decisions, sync_runs
  schemas/     Pydantic request/response models
  services/    business logic (ingestion, alert rules, workflow, dashboard, presenters)
  api/routes/  auth users dashboard fields alerts investigations reviews decisions settings sync
  integrations/ Snowflake client
  sync.py      `uv run sync` — migrations + Snowflake sync
  cli.py       uv scripts (api / api-dev / api-gunicorn)
  manage.py    management CLI (lint/test/security)
  main.py      FastAPI app
migrations/    Alembic
tests/
```
