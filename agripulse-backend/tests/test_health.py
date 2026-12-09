import importlib

import pytest
from fastapi.testclient import TestClient

import app.main
from app.core.config import get_settings


def test_probes(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/health/healthz").json() == {"status": "ok"}
    assert client.get("/health/readyz/").json() == {"status": "ready"}
    assert client.get("/api/health").json() == {"status": "ok"}


@pytest.fixture()
def prefixed_client(monkeypatch):
    monkeypatch.setenv("CONTEXT", "service/")
    get_settings.cache_clear()
    yield TestClient(importlib.reload(app.main).app)
    monkeypatch.delenv("CONTEXT")
    get_settings.cache_clear()
    importlib.reload(app.main)


def test_context_path_prefix(prefixed_client):
    assert prefixed_client.get("/service/health").status_code == 200
    assert prefixed_client.get("/service/health/healthz").status_code == 200
    assert prefixed_client.get("/service/api/docs").status_code == 200
    r = prefixed_client.post(
        "/service/api/auth/login", json={"email": "nobody@example.com", "password": "wrong-password"}
    )
    assert r.status_code == 401
    assert prefixed_client.get("/api/health").status_code == 404
