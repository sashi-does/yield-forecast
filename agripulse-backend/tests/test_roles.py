"""Role model: Field Managers run field operations, Agronomists review, Admins do everything."""


def _monitoring_field(client, headers):
    items = client.get("/api/fields?season=2026&status=monitoring&page_size=100", headers=headers).json()["items"]
    return items[-1]["field_code"]


def test_agronomist_cannot_run_field_operations(client, agronomist):
    alert = client.get("/api/alerts?status=new&page_size=1", headers=agronomist).json()["items"][0]
    assert client.patch(f"/api/alerts/{alert['id']}/status", headers=agronomist, json={"status": "acknowledged"}).status_code == 403
    assert client.post(f"/api/alerts/{alert['id']}/investigation", headers=agronomist).status_code == 403
    code = _monitoring_field(client, agronomist)
    r = client.post("/api/investigations", headers=agronomist, json={"field_code": code, "reason": "Looks off"})
    assert r.status_code == 403


def test_agronomist_may_add_notes_but_not_actions(client, manager, agronomist):
    code = _monitoring_field(client, manager)
    inv = client.post("/api/investigations", headers=manager, json={"field_code": code, "reason": "Check canopy"})
    assert inv.status_code == 201, inv.text
    inv_id = inv.json()["id"]
    note = client.post(f"/api/investigations/{inv_id}/entries", headers=agronomist, json={"kind": "note", "content": "Likely N deficiency"})
    assert note.status_code == 201
    action = client.post(f"/api/investigations/{inv_id}/entries", headers=agronomist, json={"kind": "action", "content": "Sprayed"})
    assert action.status_code == 403
    assert client.patch(f"/api/investigations/{inv_id}", headers=agronomist, json={"findings": "x"}).status_code == 403
    assert client.post(f"/api/investigations/{inv_id}/submit-review", headers=agronomist, json={}).status_code == 403


def test_admin_can_do_both_sides(client, admin):
    alert = client.get("/api/alerts?status=new&page_size=1", headers=admin).json()["items"][0]
    assert client.patch(f"/api/alerts/{alert['id']}/status", headers=admin, json={"status": "acknowledged"}).status_code == 200
    assert client.get("/api/users", headers=admin).status_code == 200


def test_only_admin_manages_users(client, manager, agronomist):
    assert client.get("/api/users", headers=manager).status_code == 403
    assert client.get("/api/users", headers=agronomist).status_code == 403
