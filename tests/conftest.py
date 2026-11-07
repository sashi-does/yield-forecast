import os

# In-memory database: nothing is written to disk.
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-that-is-long-enough-0123456789"
os.environ["DEMO_LOGIN_ENABLED"] = "false"
os.environ["SYNC_SCHEDULER_ENABLED"] = "false"
for _key in ("SNOWFLAKE_ACCOUNT", "SNOWFLAKE_USER", "SNOWFLAKE_PASSWORD"):
    os.environ[_key] = ""

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db.base import Base  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.schemas.risk import RiskRecordIn  # noqa: E402
from app.services.ingestion import ingest_records  # noqa: E402
from tests.pipeline_fixture import records  # noqa: E402

PASSWORD = "Harvest2026"
USERS = {
    "admin": ("Test Admin", "admin@example.com", "admin"),
    "agronomist": ("Test Agronomist", "agronomist@example.com", "agronomist"),
    "manager": ("Test Manager", "manager@example.com", "field_manager"),
}


@pytest.fixture(scope="session", autouse=True)
def seeded_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    client = TestClient(app)
    # The first account may self-register as admin; later admins are blocked.
    for name, email, role in USERS.values():
        r = client.post(
            "/api/auth/register",
            json={
                "full_name": name,
                "email": email,
                "password": PASSWORD,
                "confirm_password": PASSWORD,
                "role": role,
            },
        )
        assert r.status_code == 201, r.text
    db = SessionLocal()
    try:
        history = [RiskRecordIn.model_validate(r) for r in records(season=2025)]
        current = [RiskRecordIn.model_validate(r) for r in records()]
        ingest_records(db, history, raise_alerts=False)
        ingest_records(db, current)
    finally:
        db.close()
    yield
    engine.dispose()


@pytest.fixture()
def client():
    return TestClient(app)


def login(client, email):
    r = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture()
def manager(client):
    return login(client, USERS["manager"][1])


@pytest.fixture()
def agronomist(client):
    return login(client, USERS["agronomist"][1])


@pytest.fixture()
def admin(client):
    return login(client, USERS["admin"][1])


@pytest.fixture()
def db():
    s = SessionLocal()
    yield s
    s.close()
