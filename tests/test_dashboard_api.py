from datetime import date
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from api.auth import hash_password, make_token
from api.db import get_conn
from api.main import app


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def dashboard_user():
    email = f"dashboard-test-{uuid4().hex}@example.test"
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """INSERT INTO users (email, full_name, password_hash)
               VALUES (%s, %s, %s) RETURNING user_id""",
            (email, "Dashboard Test", hash_password("temporary-dashboard-password")),
        )
        user_id = cur.fetchone()["user_id"]
    try:
        yield user_id
    finally:
        with get_conn() as conn, conn.cursor() as cur:
            cur.execute("DELETE FROM users WHERE user_id = %s", (user_id,))


def headers_for(user_id):
    return {"Authorization": f"Bearer {make_token(user_id)}"}


def test_data_browser_requires_login_and_filters_country_year(client, dashboard_user):
    assert client.get("/api/data").status_code == 401

    response = client.get(
        "/api/data",
        params={"country": "South Sudan", "year_from": 2025, "year_to": 2025},
        headers=headers_for(dashboard_user),
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["years"]
    assert payload["records"]
    assert payload["flows"]
    assert all(row["year"] == 2025 for row in payload["flows"])
    assert all(row["country"] == "South Sudan" and row["year"] == 2025 for row in payload["records"])


def test_admin_user_management_is_role_protected(client, dashboard_user):
    auth = headers_for(dashboard_user)
    assert client.get("/api/admin/users", headers=auth).status_code == 403

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("UPDATE users SET role = 'admin' WHERE user_id = %s", (dashboard_user,))

    assert client.get("/api/admin/users", headers=auth).status_code == 200
    self_disable = client.patch(
        f"/api/admin/users/{dashboard_user}",
        headers=auth,
        json={"is_active": False},
    )
    assert self_disable.status_code == 400


def test_authenticated_forecast_runs_with_shipped_models(client, dashboard_user):
    response = client.get(
        "/api/forecast",
        params={"country": "Uganda", "start_year": 2026, "years": 3},
        headers=headers_for(dashboard_user),
    )

    assert response.status_code == 200
    result = response.json()
    assert [row["year"] for row in result["predictions"]] == [2026, 2027, 2028]
    assert result["predictions"][0]["total"] >= 0


def test_origin_scenarios_are_saved_and_scoped_to_the_owner(client, dashboard_user):
    headers = headers_for(dashboard_user)
    options = client.get("/api/prediction-options", headers=headers)
    assert options.status_code == 200
    first_future_year = options.json()["first_future_year"]
    assert first_future_year > date.today().year

    prediction = client.post(
        "/api/predictions",
        headers=headers,
        json={
            "origin": "Uganda",
            "destinations": ["Kenya", "South Sudan"],
            "start_year": first_future_year,
            "years": 2,
            "conflict_intensity": 6,
        },
    )
    assert prediction.status_code == 200
    prediction_payload = prediction.json()
    assert prediction_payload["selected_destinations"] == ["Kenya", "South Sudan"]
    projected_years = prediction_payload["annual"]
    assert [row["year"] for row in projected_years] == [first_future_year, first_future_year + 1]
    assert all(row["year"] > date.today().year for row in projected_years)
    assert all({route["country"] for route in row["destinations"]} <= {"Kenya", "South Sudan"} for row in projected_years)
    assert all({host["country"] for host in row["host_outlooks"]} == {"Kenya", "South Sudan"} for row in projected_years)

    historical = client.post(
        "/api/predictions",
        headers=headers,
        json={"origin": "Uganda", "start_year": first_future_year - 1},
    )
    assert historical.status_code == 400
    no_destinations = client.post(
        "/api/predictions",
        headers=headers,
        json={"origin": "Uganda", "destinations": []},
    )
    assert no_destinations.status_code == 422

    created = client.post(
        "/api/origin-scenarios",
        headers=headers,
        json={
            "origin": "Uganda",
            "destinations": ["Kenya", "South Sudan"],
            "start_year": first_future_year,
            "years": 2,
            "conflict_intensity": 6,
        },
    )
    assert created.status_code == 201
    scenario_id = created.json()["scenario_id"]

    listed = client.get("/api/origin-scenarios", headers=headers)
    assert listed.status_code == 200
    assert listed.json()["scenarios"][0]["origin"] == "Uganda"
    assert listed.json()["scenarios"][0]["selected_destinations"] == ["Kenya", "South Sudan"]

    report = client.get(f"/api/origin-scenarios/{scenario_id}", headers=headers)
    assert report.status_code == 200
    payload = report.json()
    assert payload["conflict_intensity"] == 6
    assert payload["report"]["annual"][0]["destinations"]
    assert [host["country"] for host in payload["report"]["annual"][0]["host_outlooks"]] == ["Kenya", "South Sudan"]

    other_user = f"origin-owner-{uuid4().hex}@example.test"
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """INSERT INTO users (email, full_name, password_hash)
               VALUES (%s, %s, %s) RETURNING user_id""",
            (other_user, "Other User", hash_password("temporary-dashboard-password")),
        )
        other_user_id = cur.fetchone()["user_id"]
    try:
        assert client.get(f"/api/origin-scenarios/{scenario_id}", headers=headers_for(other_user_id)).status_code == 404
    finally:
        with get_conn() as conn, conn.cursor() as cur:
            cur.execute("DELETE FROM users WHERE user_id = %s", (other_user_id,))

    assert client.delete(f"/api/origin-scenarios/{scenario_id}", headers=headers).status_code == 204
