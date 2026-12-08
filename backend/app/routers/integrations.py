"""Google Calendar (server-side, read-only) and route estimates.

Each endpoint answers 503 with a clear message when its credentials aren't
configured, instead of pretending to work.
"""

from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import CalendarConnection
from app.schemas import ConnectionOut, EngineEvent, GoogleConnectIn, TravelIn, TravelOut
from app.security import CurrentUser, TokenCipher
from app.services import google

router = APIRouter(tags=["integrations"])
DB = Annotated[Session, Depends(get_db)]


def _require_google() -> tuple[str, str]:
    s = get_settings()
    if not s.google_calendar_configured:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Google Calendar isn’t configured on this server (needs RISE_GOOGLE_OAUTH_CLIENT_ID, RISE_GOOGLE_OAUTH_CLIENT_SECRET and RISE_TOKEN_ENCRYPTION_KEY)",
        )
    return s.google_oauth_client_id or "", s.google_oauth_client_secret or ""


@router.get("/calendar/connections", response_model=list[ConnectionOut])
def list_connections(user: CurrentUser, db: DB) -> list[CalendarConnection]:
    return list(db.scalars(select(CalendarConnection).where(CalendarConnection.user_id == user.id)))


@router.post("/calendar/google/connect", response_model=ConnectionOut, status_code=status.HTTP_201_CREATED)
def connect_google(body: GoogleConnectIn, user: CurrentUser, db: DB) -> CalendarConnection:
    client_id, client_secret = _require_google()
    try:
        tokens = google.exchange_code(code=body.code, redirect_uri=body.redirect_uri, code_verifier=body.code_verifier, client_id=client_id, client_secret=client_secret)
    except google.GoogleError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e)) from None
    if not tokens.account_sub:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Google didn’t identify the account")
    cipher = TokenCipher()
    conn = db.scalar(
        select(CalendarConnection).where(CalendarConnection.user_id == user.id, CalendarConnection.provider == "google", CalendarConnection.external_account_id == tokens.account_sub)
    ) or CalendarConnection(user_id=user.id, provider="google", external_account_id=tokens.account_sub)
    conn.account_email = tokens.account_email
    conn.access_token_encrypted = cipher.encrypt(tokens.access_token)
    if tokens.refresh_token:  # Google only returns it on first consent
        conn.refresh_token_encrypted = cipher.encrypt(tokens.refresh_token)
    conn.token_expires_at = tokens.expires_at
    conn.scopes = tokens.scope
    conn.sync_status = "ok"
    db.add(conn)
    db.commit()
    return conn


@router.delete("/calendar/connections/{connection_id}", status_code=status.HTTP_204_NO_CONTENT)
def disconnect(connection_id: str, user: CurrentUser, db: DB) -> Response:
    conn = db.scalar(select(CalendarConnection).where(CalendarConnection.id == connection_id, CalendarConnection.user_id == user.id))
    if conn is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Connection not found")
    if conn.refresh_token_encrypted:
        try:
            google.revoke(TokenCipher().decrypt(conn.refresh_token_encrypted))
        except RuntimeError:
            pass
    db.delete(conn)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _access_token(conn: CalendarConnection, db: Session, cipher: TokenCipher, client_id: str, client_secret: str) -> str:
    if conn.access_token_encrypted and conn.token_expires_at and conn.token_expires_at > datetime.now(UTC):
        return cipher.decrypt(conn.access_token_encrypted)
    if not conn.refresh_token_encrypted:
        raise google.GoogleError("Google access expired. Reconnect your calendar.")
    tokens = google.refresh(refresh_token=cipher.decrypt(conn.refresh_token_encrypted), client_id=client_id, client_secret=client_secret)
    conn.access_token_encrypted = cipher.encrypt(tokens.access_token)
    conn.token_expires_at = tokens.expires_at
    db.commit()
    return tokens.access_token


@router.get("/calendar/google/events", response_model=list[EngineEvent])
def google_events(
    user: CurrentUser,
    db: DB,
    start: Annotated[datetime, Query()],
    end: Annotated[datetime, Query()],
) -> list[dict]:
    client_id, client_secret = _require_google()
    if start.tzinfo is None or end.tzinfo is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "start and end need a UTC offset")
    if end <= start or end - start > timedelta(days=31):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Range must be positive and at most 31 days")
    cipher = TokenCipher()
    events: list[dict] = []
    for conn in db.scalars(select(CalendarConnection).where(CalendarConnection.user_id == user.id, CalendarConnection.provider == "google")):
        try:
            events.extend(google.list_events(access_token=_access_token(conn, db, cipher, client_id, client_secret), start=start, end=end))
            conn.sync_status, conn.last_synced_at = "ok", datetime.now(UTC)
        except google.GoogleError as e:
            conn.sync_status = "error"
            db.commit()
            # Fail loudly: partial data could hide an early commitment.
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e)) from None
    db.commit()
    return events


@router.post("/travel/estimate", response_model=TravelOut)
def travel_estimate(body: TravelIn, user: CurrentUser) -> TravelOut:
    key = get_settings().google_maps_api_key
    if not key:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Route estimates aren’t configured on this server (needs RISE_GOOGLE_MAPS_API_KEY)")
    try:
        minutes = google.route_minutes(api_key=key, origin=body.origin, destination=body.destination, mode=body.mode, arrive_by=body.arrive_by)
    except google.GoogleError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e)) from None
    return TravelOut(minutes=minutes)
