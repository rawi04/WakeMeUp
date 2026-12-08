"""Google Calendar (read-only) and Google Routes clients.

The HTTP client is injectable so tests can use ``httpx.MockTransport``.
Tokens and addresses are never logged.
"""

import math
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import quote

import httpx
import jwt

TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
CALENDAR_API = "https://www.googleapis.com/calendar/v3"
ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"

# Minimum scopes: read events and the list of calendars. No write access.
CALENDAR_SCOPES = (
    "openid email "
    "https://www.googleapis.com/auth/calendar.events.readonly "
    "https://www.googleapis.com/auth/calendar.calendarlist.readonly"
)

ROUTES_MODE = {"walking": "WALK", "cycling": "BICYCLE", "transit": "TRANSIT", "driving": "DRIVE"}


class GoogleError(Exception):
    """Upstream failure. Message is safe to show (contains no secrets)."""


@dataclass(frozen=True)
class TokenSet:
    access_token: str
    refresh_token: str | None
    expires_at: datetime
    scope: str
    account_sub: str | None
    account_email: str | None


def _client(client: httpx.Client | None) -> httpx.Client:
    return client or httpx.Client(timeout=10.0)


def _token_set(body: dict[str, Any]) -> TokenSet:
    sub = email = None
    if body.get("id_token"):
        # Received directly from Google's token endpoint over TLS in this same
        # request, so signature verification is not required to read claims.
        claims = jwt.decode(body["id_token"], options={"verify_signature": False})
        sub, email = claims.get("sub"), claims.get("email")
    return TokenSet(
        access_token=body["access_token"],
        refresh_token=body.get("refresh_token"),
        expires_at=datetime.now(UTC) + timedelta(seconds=int(body.get("expires_in", 3600)) - 60),
        scope=body.get("scope", ""),
        account_sub=sub,
        account_email=email,
    )


def exchange_code(*, code: str, redirect_uri: str, code_verifier: str, client_id: str, client_secret: str, client: httpx.Client | None = None) -> TokenSet:
    r = _client(client).post(
        TOKEN_URL,
        data={
            "code": code,
            "redirect_uri": redirect_uri,
            "code_verifier": code_verifier,
            "client_id": client_id,
            "client_secret": client_secret,
            "grant_type": "authorization_code",
        },
    )
    if r.status_code != 200:
        raise GoogleError("Google rejected the sign-in code. Try connecting again.")
    return _token_set(r.json())


def refresh(*, refresh_token: str, client_id: str, client_secret: str, client: httpx.Client | None = None) -> TokenSet:
    r = _client(client).post(
        TOKEN_URL,
        data={"refresh_token": refresh_token, "client_id": client_id, "client_secret": client_secret, "grant_type": "refresh_token"},
    )
    if r.status_code != 200:
        raise GoogleError("Google access was revoked or expired. Reconnect your calendar.")
    return _token_set(r.json())


def revoke(token: str, client: httpx.Client | None = None) -> None:
    try:
        _client(client).post(REVOKE_URL, data={"token": token})
    except httpx.HTTPError:
        pass  # Best effort; local deletion proceeds regardless.


def _event_to_engine(calendar_id: str, e: dict[str, Any]) -> dict[str, Any] | None:
    start, end = e.get("start", {}), e.get("end", {})
    all_day = "date" in start and "dateTime" not in start
    s = start.get("dateTime") or (f"{start['date']}T00:00:00Z" if start.get("date") else None)
    t = end.get("dateTime") or (f"{end['date']}T00:00:00Z" if end.get("date") else None)
    if not s or not t:
        return None
    conference = e.get("hangoutLink")
    for ep in (e.get("conferenceData") or {}).get("entryPoints", []):
        if ep.get("entryPointType") == "video" and ep.get("uri"):
            conference = ep["uri"]
            break
    status = e.get("status", "confirmed")
    return {
        "id": e["id"],
        "calendarId": calendar_id,
        "title": e.get("summary") or "Untitled event",
        "start": s,
        "end": t,
        "allDay": all_day,
        "location": e.get("location"),
        "conferenceUrl": conference,
        "isOnline": None,  # let the engine decide (hybrid events count as in person)
        "status": status if status in ("confirmed", "tentative", "cancelled") else "confirmed",
    }


def list_events(*, access_token: str, start: datetime, end: datetime, client: httpx.Client | None = None) -> list[dict[str, Any]]:
    c = _client(client)
    headers = {"Authorization": f"Bearer {access_token}"}
    cals = c.get(f"{CALENDAR_API}/users/me/calendarList", headers=headers, params={"minAccessRole": "reader"})
    if cals.status_code != 200:
        raise GoogleError("Couldn’t list your Google calendars.")
    out: list[dict[str, Any]] = []
    for cal in cals.json().get("items", []):
        if cal.get("selected") is False:
            continue
        cal_id = cal["id"]
        page_token: str | None = None
        while True:
            params = {
                "timeMin": start.isoformat(),
                "timeMax": end.isoformat(),
                "singleEvents": "true",  # expand recurring events
                "showDeleted": "true",  # surface cancellations so plans update
                "orderBy": "startTime",
                "maxResults": "250",
            }
            if page_token:
                params["pageToken"] = page_token
            r = c.get(f"{CALENDAR_API}/calendars/{quote(cal_id, safe='')}/events", headers=headers, params=params)
            if r.status_code != 200:
                raise GoogleError("Couldn’t read events from Google Calendar.")
            body = r.json()
            out.extend(ev for e in body.get("items", []) if (ev := _event_to_engine(cal_id, e)))
            page_token = body.get("nextPageToken")
            if not page_token:
                break
    return out


def route_minutes(*, api_key: str, origin: str, destination: str, mode: str, arrive_by: datetime, client: httpx.Client | None = None) -> int | None:
    body: dict[str, Any] = {
        "origin": {"address": origin},
        "destination": {"address": destination},
        "travelMode": ROUTES_MODE[mode],
    }
    if mode == "transit":
        body["arrivalTime"] = arrive_by.astimezone(UTC).isoformat().replace("+00:00", "Z")
    elif mode == "driving":
        body["routingPreference"] = "TRAFFIC_AWARE"
    r = _client(client).post(
        ROUTES_URL,
        json=body,
        headers={"X-Goog-Api-Key": api_key, "X-Goog-FieldMask": "routes.duration"},
    )
    if r.status_code != 200:
        raise GoogleError("Route estimate unavailable.")
    routes = r.json().get("routes") or []
    if not routes or "duration" not in routes[0]:
        return None
    seconds = float(str(routes[0]["duration"]).rstrip("s"))
    return math.ceil(seconds / 60)
