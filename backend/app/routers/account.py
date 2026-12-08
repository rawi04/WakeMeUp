from typing import Annotated, Any

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Alarm, CalendarConnection, User, UserPreferences, WakeUpPlan
from app.schemas import AlarmOut, ConnectionOut, PlanOut, PreferencesIO, UserOut, UserPatch
from app.routers.planning import routine_out
from app.security import CurrentUser, TokenCipher
from app.services import google

router = APIRouter(prefix="/me", tags=["account"])
DB = Annotated[Session, Depends(get_db)]


@router.get("", response_model=UserOut)
def me(user: CurrentUser) -> User:
    return user


@router.patch("", response_model=UserOut)
def update_me(body: UserPatch, user: CurrentUser, db: DB) -> User:
    user.timezone = body.timezone
    db.commit()
    return user


def _prefs(user: User, db: Session) -> UserPreferences:
    if user.preferences is None:
        user.preferences = UserPreferences()
        db.flush()
    return user.preferences


@router.get("/preferences", response_model=PreferencesIO)
def get_preferences(user: CurrentUser, db: DB) -> UserPreferences:
    prefs = _prefs(user, db)
    db.commit()
    return prefs


@router.put("/preferences", response_model=PreferencesIO)
def put_preferences(body: PreferencesIO, user: CurrentUser, db: DB) -> UserPreferences:
    prefs = _prefs(user, db)
    for k, v in body.model_dump().items():
        setattr(prefs, k, v)
    db.commit()
    return prefs


@router.get("/export")
def export(user: CurrentUser, db: DB) -> dict[str, Any]:
    """Everything stored about the user, minus secrets (tokens are never exported)."""
    return {
        "user": UserOut.model_validate(user).model_dump(),
        "preferences": PreferencesIO.model_validate(_prefs(user, db)).model_dump(),
        "routines": [routine_out(r).model_dump() for r in user.routines],
        "plans": [PlanOut.model_validate(p).model_dump(mode="json") for p in db.scalars(select(WakeUpPlan).where(WakeUpPlan.user_id == user.id))],
        "alarms": [AlarmOut.model_validate(a).model_dump(mode="json") for a in db.scalars(select(Alarm).where(Alarm.user_id == user.id))],
        "calendar_connections": [ConnectionOut.model_validate(c).model_dump(mode="json") for c in db.scalars(select(CalendarConnection).where(CalendarConnection.user_id == user.id))],
    }


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(user: CurrentUser, db: DB) -> Response:
    # Revoke provider access first (best effort), then delete; FKs cascade the rest.
    for conn in db.scalars(select(CalendarConnection).where(CalendarConnection.user_id == user.id)):
        if conn.refresh_token_encrypted:
            try:
                google.revoke(TokenCipher().decrypt(conn.refresh_token_encrypted))
            except RuntimeError:
                pass
    db.execute(delete(User).where(User.id == user.id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
