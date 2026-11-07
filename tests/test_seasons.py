"""Past seasons are browsable: fields, dashboard and field detail follow the selected season."""


def test_filter_options_list_every_season(client, manager):
    assert client.get("/api/fields/filters", headers=manager).json()["seasons"][:2] == [2026, 2025]


def test_fields_list_for_a_past_season(client, manager):
    page = client.get("/api/fields?season=2025&page_size=100", headers=manager).json()
    assert page["total"] >= 24
    assert {f["season_year"] for f in page["items"]} == {2025}
    # Week shown is the last pipeline week of that season.
    assert all(f["risk"]["week_index"] == 7 for f in page["items"] if f["field_code"].startswith("TST"))


def test_dashboard_for_a_past_season(client, manager):
    d = client.get("/api/dashboard?season_year=2025", headers=manager).json()
    assert d["season_year"] == 2025 and d["summary"]["total_fields"] >= 24
    assert [t["week_index"] for t in d["trend"]][:3] == [0, 1, 2]
    assert d["summary"]["open_alerts"] == 0  # alerts are only raised for the current season


def test_field_detail_and_timeline_for_a_past_season(client, manager):
    f = client.get("/api/fields/TST002?season=2025", headers=manager).json()
    assert f["season_year"] == 2025 and f["snapshot"]["season_year"] == 2025
    assert len(f["history"]) == 8 and f["profile"]["seasons"] == [2026, 2025]
    assert client.get("/api/fields/TST002/timeline?season=2025", headers=manager).status_code == 200
    assert client.get("/api/fields/TST002?season=2019", headers=manager).status_code == 404
