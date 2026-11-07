def test_register_login_me_logout(client):
    r = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test Grower",
            "email": "Test.Grower@example.com",
            "password": "Str0ngpass",
            "confirm_password": "Str0ngpass",
            "role": "field_manager",
        },
    )
    assert r.status_code == 201, r.text
    assert r.json()["user"]["email"] == "test.grower@example.com"

    dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Dup",
            "email": "test.grower@example.com",
            "password": "Str0ngpass",
            "confirm_password": "Str0ngpass",
            "role": "field_manager",
        },
    )
    assert dup.status_code == 409

    login = client.post("/api/auth/login", json={"email": "test.grower@example.com", "password": "Str0ngpass"})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["user"]["role"] == "field_manager"

    assert client.post("/api/auth/logout", headers=headers).status_code == 204
    after = client.get("/api/auth/me", headers=headers)
    assert after.status_code == 401
    assert after.json()["code"] == "token_revoked"


def test_register_validation(client):
    r = client.post(
        "/api/auth/register",
        json={"full_name": "X Y", "email": "x@example.com", "password": "abc", "confirm_password": "abd", "role": "agronomist"},
    )
    assert r.status_code == 422


def test_admin_self_registration_blocked(client):
    r = client.post(
        "/api/auth/register",
        json={
            "full_name": "Would Be Admin",
            "email": "wba@example.com",
            "password": "Str0ngpass",
            "confirm_password": "Str0ngpass",
            "role": "admin",
        },
    )
    assert r.status_code == 403


def test_bad_credentials_and_tokens(client):
    assert client.post("/api/auth/login", json={"email": "manager@example.com", "password": "nope"}).status_code == 401
    assert client.get("/api/fields").status_code == 401
    bad = client.get("/api/fields", headers={"Authorization": "Bearer not-a-jwt"})
    assert bad.status_code == 401 and bad.json()["code"] == "invalid_token"


def test_change_password_invalidates_old_tokens(client):
    client.post(
        "/api/auth/register",
        json={
            "full_name": "Pw Changer",
            "email": "pw@example.com",
            "password": "Str0ngpass",
            "confirm_password": "Str0ngpass",
            "role": "agronomist",
        },
    )
    import time

    old = client.post("/api/auth/login", json={"email": "pw@example.com", "password": "Str0ngpass"}).json()
    time.sleep(1.1)  # token iat has 1s resolution
    headers = {"Authorization": f"Bearer {old['access_token']}"}
    r = client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_password": "Str0ngpass", "new_password": "N3wpassword", "confirm_password": "N3wpassword"},
    )
    assert r.status_code == 200, r.text
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    fresh = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.get("/api/auth/me", headers=fresh).status_code == 200


def test_login_explains_why_it_failed(client):
    unknown = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "Whatever1"})
    assert unknown.status_code == 401 and unknown.json()["code"] == "account_not_found"
    wrong = client.post("/api/auth/login", json={"email": "Manager@Example.com ", "password": "Wrong12345"})
    assert wrong.status_code == 401 and wrong.json()["code"] == "wrong_password"


def test_refresh_issues_new_token_and_revokes_old(client):
    old = client.post("/api/auth/login", json={"email": "agronomist@example.com", "password": "Harvest2026"}).json()
    headers = {"Authorization": f"Bearer {old['access_token']}"}
    r = client.post("/api/auth/refresh", headers=headers)
    assert r.status_code == 200, r.text
    fresh = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.get("/api/auth/me", headers=fresh).status_code == 200
    assert client.get("/api/auth/me", headers=headers).json()["code"] == "token_revoked"


def test_demo_login_on_by_default_and_can_be_disabled(client):
    from app.core.config import Settings

    assert Settings.model_fields["demo_login_enabled"].default is True
    # conftest sets DEMO_LOGIN_ENABLED=false
    assert client.get("/api/auth/demo-accounts").json() == {"enabled": False, "accounts": []}
    assert client.post("/api/auth/demo-login", json={"role": "agronomist"}).status_code == 404


def test_demo_login_creates_one_account_per_role(client, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "demo_login_enabled", True)
    accounts = client.get("/api/auth/demo-accounts").json()["accounts"]
    assert {a["role"] for a in accounts} == {"admin", "agronomist", "field_manager"}
    for role in ("admin", "agronomist", "field_manager"):
        r = client.post("/api/auth/demo-login", json={"role": role})
        assert r.status_code == 200, r.text
        assert r.json()["user"]["role"] == role
        token = {"Authorization": f"Bearer {r.json()['access_token']}"}
        assert client.get("/api/auth/me", headers=token).status_code == 200
    again = client.post("/api/auth/demo-login", json={"role": "admin"}).json()
    assert again["user"]["email"] == "demo.admin@agripulse.dev"
