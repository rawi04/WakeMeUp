from datetime import UTC, datetime, timedelta

import httpx
import pytest
from sqlalchemy import select

from app.models import CalendarConnection
from app.security import TokenCipher, hash_password, verify_password
from app.services import google
from tests.conftest import signup

PLAN = {
    "recommended_wake_time": "2026-01-14T07:30:00Z",
    "wake_time": "2026-01-14T07:30:00Z",
    "departure_time": "2026-01-14T08:15:00Z",
    "bedtime": "2026-01-13T23:30:00Z",
    "basis": "commitment",
    "calculation_reason": [{"kind": "commitment", "label": "Lecture starts", "at": "2026-01-14T09:00:00Z", "source": "event"}],
    "fingerprint": "0a1b2c3d",
}


def alarm(kind: str = "auto", **over):
    return {"date": "2026-01-14", "kind": kind, "scheduled_time": "2026-01-14T07:30:00Z", "status": "requires_confirmation", **over}


# ----------------------------------------------------------------- auth
def test_password_hashing_roundtrip():
    h = hash_password("correct horse battery")
    assert h.startswith("scrypt$") and "correct" not in h
    assert verify_password("correct horse battery", h)
    assert not verify_password("wrong password!!", h)
    assert not verify_password("anything", None)
    assert not verify_password("anything", "garbage")


def test_register_login_and_me(client):
    headers = signup(client)
    me = client.get("/me", headers=headers).json()
    assert me["email"] == "ada@example.com" and me["timezone"] == "Europe/London"
    assert "password_hash" not in me

    r = client.post("/auth/login", json={"email": "ADA@example.com", "password": "correct horse battery"})
    assert r.status_code == 200
    assert client.post("/auth/register", json={"email": "ada@example.com", "password": "another long password"}).status_code == 409


def test_login_does_not_reveal_which_part_was_wrong(client):
    signup(client)
    a = client.post("/auth/login", json={"email": "ada@example.com", "password": "nope-nope-nope"})
    b = client.post("/auth/login", json={"email": "nobody@example.com", "password": "nope-nope-nope"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


@pytest.mark.parametrize(
    "body",
    [
        {"email": "not-an-email", "password": "long enough pw"},
        {"email": "a@example.com", "password": "short"},
        {"email": "a@example.com", "password": "long enough pw", "timezone": "Mars/Base"},
        {"email": "a@example.com", "password": "long enough pw", "is_admin": True},
    ],
)
def test_register_validates_input(client, body):
    assert client.post("/auth/register", json=body).status_code == 422


def test_requests_without_valid_token_are_rejected(client):
    assert client.get("/me").status_code == 401
    assert client.get("/me", headers={"Authorization": "Bearer not.a.jwt"}).status_code == 401


def test_google_sign_in_reports_missing_configuration(client):
    r = client.post("/auth/google", json={"id_token": "x"})
    assert r.status_code == 503


# ---------------------------------------------------------- preferences
def test_preferences_defaults_update_and_validation(client, auth):
    assert client.get("/me/preferences", headers=auth).json()["safety_buffer"] == 10
    body = client.get("/me/preferences", headers=auth).json() | {"safety_buffer": 15, "weekday_preferred_wake_time": "07:15"}
    assert client.put("/me/preferences", headers=auth, json=body).json()["safety_buffer"] == 15
    assert client.put("/me/preferences", headers=auth, json=body | {"weekday_preferred_wake_time": "25:00"}).status_code == 422
    assert client.put("/me/preferences", headers=auth, json=body | {"safety_buffer": -1}).status_code == 422


# -------------------------------------------------------------- routines
def test_routine_crud_reorder_and_single_default(client, auth):
    r = client.post("/routines", headers=auth, json={"name": "University", "steps": [{"name": "Shower", "duration": 15}, {"name": "Pack bag", "duration": 5}], "categories": ["University "], "is_default": True})
    assert r.status_code == 201
    uni = r.json()
    assert uni["total_duration"] == 20 and uni["categories"] == ["university"]

    reordered = client.put(f"/routines/{uni['id']}", headers=auth, json={"name": "University", "steps": [{"name": "Pack bag", "duration": 5}, {"name": "Shower", "duration": 20}], "is_default": True})
    assert [s["name"] for s in reordered.json()["steps"]] == ["Pack bag", "Shower"]
    assert reordered.json()["total_duration"] == 25

    gym = client.post("/routines", headers=auth, json={"name": "Gym", "steps": [{"name": "Dress", "duration": 5}], "is_default": True}).json()
    defaults = [x["id"] for x in client.get("/routines", headers=auth).json() if x["is_default"]]
    assert defaults == [gym["id"]]

    assert client.post("/routines", headers=auth, json={"name": "Empty", "steps": []}).status_code == 422
    assert client.delete(f"/routines/{uni['id']}", headers=auth).status_code == 204
    assert len(client.get("/routines", headers=auth).json()) == 1


# ------------------------------------------------------- plans & alarms
def test_plan_upsert_confirmation_resets_when_decision_changes(client, auth):
    assert client.put("/plans/2026-01-14", headers=auth, json=PLAN).status_code == 200
    assert client.post("/plans/2026-01-14/confirm", headers=auth).json()["status"] == "confirmed"
    same = client.put("/plans/2026-01-14", headers=auth, json=PLAN).json()
    assert same["status"] == "confirmed"
    moved = client.put("/plans/2026-01-14", headers=auth, json=PLAN | {"wake_time": "2026-01-14T08:00:00Z", "fingerprint": "ffffffff"}).json()
    assert moved["status"] == "planned" and moved["confirmed_at"] is None
    listed = client.get("/plans", headers=auth, params={"from": "2026-01-01", "to": "2026-01-31"}).json()
    assert len(listed) == 1 and listed[0]["wake_time"].startswith("2026-01-14T08:00:00")


def test_plan_rejects_naive_datetimes(client, auth):
    assert client.put("/plans/2026-01-14", headers=auth, json=PLAN | {"wake_time": "2026-01-14T07:30:00"}).status_code == 422


def test_alarm_duplicate_prevention_and_idempotent_retries(client, auth):
    client.put("/plans/2026-01-14", headers=auth, json=PLAN)
    first = client.put("/alarms/a1", headers=auth, json=alarm())
    assert first.status_code == 200 and first.json()["wake_up_plan_id"] is not None
    # Retrying the same request is safe.
    assert client.put("/alarms/a1", headers=auth, json=alarm(status="scheduled")).status_code == 200
    # A second automatic alarm for the same day is refused.
    assert client.put("/alarms/a2", headers=auth, json=alarm()).status_code == 409
    # Manual alarms on the same day are fine.
    assert client.put("/alarms/m1", headers=auth, json=alarm("manual")).status_code == 200
    assert len(client.get("/alarms", headers=auth).json()) == 2
    assert client.put("/alarms/m2", headers=auth, json=alarm(status="ringing")).status_code == 422


def test_users_cannot_see_or_touch_each_others_data(client, auth):
    other = signup(client, "bob@example.com")
    routine = client.post("/routines", headers=auth, json={"name": "Mine", "steps": [{"name": "x", "duration": 1}]}).json()
    client.put("/alarms/a1", headers=auth, json=alarm())

    assert client.get("/routines", headers=other).json() == []
    assert client.put(f"/routines/{routine['id']}", headers=other, json={"name": "Hijack", "steps": [{"name": "x", "duration": 1}]}).status_code == 404
    assert client.delete(f"/routines/{routine['id']}", headers=other).status_code == 404
    assert client.put("/alarms/a1", headers=other, json=alarm()).status_code == 404
    assert client.delete("/alarms/a1", headers=other).status_code == 404
    assert client.get("/alarms", headers=other).json() == []


# --------------------------------------------------------- data rights
def test_export_and_account_deletion(client, auth, db_session):
    client.put("/plans/2026-01-14", headers=auth, json=PLAN)
    client.put("/alarms/a1", headers=auth, json=alarm())
    with db_session() as s:
        user_id = client.get("/me", headers=auth).json()["id"]
        s.add(CalendarConnection(user_id=user_id, provider="google", external_account_id="g1", refresh_token_encrypted=TokenCipher().encrypt("secret-refresh"), scopes=""))
        s.commit()

    exported = client.get("/me/export", headers=auth)
    assert exported.status_code == 200
    body = exported.text
    assert "secret-refresh" not in body and "token_encrypted" not in body
    assert len(exported.json()["calendar_connections"]) == 1

    revoked: list[str] = []
    original = google.revoke
    google.revoke = lambda token, client=None: revoked.append(token)  # type: ignore[assignment]
    try:
        assert client.delete("/me", headers=auth).status_code == 204
    finally:
        google.revoke = original
    assert revoked == ["secret-refresh"]
    assert client.get("/me", headers=auth).status_code == 401
    with db_session() as s:
        assert s.scalars(select(CalendarConnection)).all() == []


# ---------------------------------------------------------- integrations
def test_integrations_report_missing_configuration(client, auth):
    assert client.post("/travel/estimate", headers=auth, json={"origin": "Home St", "destination": "Campus", "mode": "transit", "arrive_by": "2026-01-14T08:45:00Z"}).status_code == 503
    assert client.get("/calendar/google/events", headers=auth, params={"start": "2026-01-14T00:00:00Z", "end": "2026-01-15T00:00:00Z"}).status_code == 503
    assert client.get("/health").json()["integrations"] == {"google_signin": False, "google_calendar": False, "routes": False}


def test_token_cipher_roundtrip_and_wrong_key(settings):
    from cryptography.fernet import Fernet

    c = TokenCipher()
    ct = c.encrypt("ya29.token")
    assert "ya29" not in ct and c.decrypt(ct) == "ya29.token"
    with pytest.raises(RuntimeError):
        TokenCipher(Fernet.generate_key().decode()).decrypt(ct)


def _mock(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_google_events_mapping_handles_all_day_cancelled_and_video_links():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["Authorization"] == "Bearer AT"
        if request.url.path.endswith("/calendarList"):
            return httpx.Response(200, json={"items": [{"id": "primary"}, {"id": "hidden", "selected": False}]})
        assert request.url.params["singleEvents"] == "true"
        return httpx.Response(
            200,
            json={
                "items": [
                    {"id": "1", "summary": "Lecture", "status": "confirmed", "start": {"dateTime": "2026-01-14T09:00:00Z"}, "end": {"dateTime": "2026-01-14T10:00:00Z"}, "location": "Hall"},
                    {"id": "2", "summary": "Holiday", "start": {"date": "2026-01-14"}, "end": {"date": "2026-01-15"}},
                    {"id": "3", "status": "cancelled", "start": {"dateTime": "2026-01-14T07:00:00Z"}, "end": {"dateTime": "2026-01-14T08:00:00Z"}},
                    {"id": "4", "summary": "Call", "start": {"dateTime": "2026-01-14T11:00:00Z"}, "end": {"dateTime": "2026-01-14T11:30:00Z"}, "conferenceData": {"entryPoints": [{"entryPointType": "video", "uri": "https://meet.google.com/x"}]}},
                ]
            },
        )

    events = google.list_events(access_token="AT", start=datetime(2026, 1, 14, tzinfo=UTC), end=datetime(2026, 1, 15, tzinfo=UTC), client=_mock(handler))
    by_id = {e["id"]: e for e in events}
    assert set(by_id) == {"1", "2", "3", "4"}
    assert by_id["2"]["allDay"] is True
    assert by_id["3"]["status"] == "cancelled" and by_id["3"]["title"] == "Untitled event"
    assert by_id["4"]["conferenceUrl"] == "https://meet.google.com/x"


def test_google_errors_are_raised_not_swallowed():
    with pytest.raises(google.GoogleError):
        google.list_events(access_token="AT", start=datetime.now(UTC), end=datetime.now(UTC) + timedelta(days=1), client=_mock(lambda r: httpx.Response(401)))


def test_route_minutes_rounds_up_and_uses_arrival_time_for_transit():
    seen: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen.update(__import__("json").loads(request.content))
        assert request.headers["X-Goog-FieldMask"] == "routes.duration"
        return httpx.Response(200, json={"routes": [{"duration": "1501s"}]})

    m = google.route_minutes(api_key="k", origin="A", destination="B", mode="transit", arrive_by=datetime(2026, 1, 14, 8, 45, tzinfo=UTC), client=_mock(handler))
    assert m == 26
    assert seen["travelMode"] == "TRANSIT" and seen["arrivalTime"] == "2026-01-14T08:45:00Z"
    assert google.route_minutes(api_key="k", origin="A", destination="B", mode="walking", arrive_by=datetime.now(UTC), client=_mock(lambda r: httpx.Response(200, json={}))) is None


def test_google_sign_in_never_relinks_an_email_to_a_different_google_identity(client, monkeypatch):
    from app.config import get_settings
    from google.oauth2 import id_token

    monkeypatch.setenv("RISE_GOOGLE_SIGNIN_CLIENT_IDS", "client-1")
    get_settings.cache_clear()
    claims = {"sub": "google-A", "email": "sam@example.com", "email_verified": True}
    monkeypatch.setattr(id_token, "verify_oauth2_token", lambda *a, **k: dict(claims))

    first = client.post("/auth/google", json={"id_token": "t"})
    assert first.status_code == 200
    assert client.post("/auth/google", json={"id_token": "t"}).json()["user"]["id"] == first.json()["user"]["id"]

    claims["sub"] = "google-B"  # same email, different Google account
    assert client.post("/auth/google", json={"id_token": "t"}).status_code == 409


def test_alarm_ids_are_validated(client, auth):
    assert client.put("/alarms/" + "x" * 37, headers=auth, json=alarm()).status_code == 422
    assert client.put("/alarms/bad%20id", headers=auth, json=alarm()).status_code == 422
