from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from api.db import get_conn
from api.main import _contact_attempts, _contact_attempts_lock, app


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def clear_contact_rate_limit():
    with _contact_attempts_lock:
        _contact_attempts.clear()


@pytest.fixture
def contact_email():
    email = f"contact-test-{uuid4().hex}@example.test"
    yield email
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM contact_messages WHERE email = %s", (email,))


def valid_payload(email):
    return {
        "name": "Test Sender",
        "email": email,
        "subject": "Test contact message",
        "message": "A message submitted by the API test.",
    }


def test_valid_contact_message_is_saved(client, contact_email):
    payload = valid_payload(contact_email)

    response = client.post("/api/contact", json=payload)

    assert response.status_code == 201
    assert response.json() == {"ok": True}
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """SELECT name, email, subject, message, created_at
               FROM contact_messages WHERE email = %s""",
            (contact_email,),
        )
        saved = cur.fetchone()
    assert saved is not None
    assert {key: saved[key] for key in ("name", "email", "subject", "message")} == payload
    assert saved["created_at"] is not None


def test_invalid_email_is_rejected(client, contact_email):
    payload = valid_payload(contact_email)
    payload["email"] = "not-an-email"

    response = client.post("/api/contact", json=payload)

    assert response.status_code == 422


def test_empty_fields_are_rejected(client, contact_email):
    payload = {key: "" for key in valid_payload(contact_email)}

    response = client.post("/api/contact", json=payload)

    assert response.status_code == 422


def test_honeypot_returns_success_without_saving(client, contact_email):
    payload = valid_payload(contact_email)
    payload["website"] = "spam.example"

    response = client.post("/api/contact", json=payload)

    assert response.status_code == 201
    assert response.json() == {"ok": True}
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT count(*) AS count FROM contact_messages WHERE email = %s", (contact_email,))
        assert cur.fetchone()["count"] == 0


def test_sixth_contact_message_in_an_hour_is_rate_limited(client, contact_email):
    payload = valid_payload(contact_email)

    responses = [client.post("/api/contact", json=payload) for _ in range(6)]

    assert [response.status_code for response in responses] == [201] * 5 + [429]
    assert "Too many messages" in responses[-1].json()["detail"]
