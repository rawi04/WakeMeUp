from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_db
from app.models import User, UserPreferences
from app.schemas import GoogleSignInIn, LoginIn, RegisterIn, TokenOut, UserOut
from app.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])
DB = Annotated[Session, Depends(get_db)]


def _session(user: User) -> TokenOut:
    return TokenOut(access_token=create_access_token(user.id), user=UserOut.model_validate(user))


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, db: DB) -> TokenOut:
    user = User(email=body.email.lower(), password_hash=hash_password(body.password), timezone=body.timezone)
    user.preferences = UserPreferences()
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists") from None
    return _session(user)


@router.post("/login", response_model=TokenOut)
def login(body: LoginIn, db: DB) -> TokenOut:
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not verify_password(body.password, user.password_hash if user else None) or user is None:
        # Same message for unknown email and wrong password (no account enumeration).
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email or password is incorrect")
    return _session(user)


@router.post("/google", response_model=TokenOut)
def google_sign_in(body: GoogleSignInIn, db: DB) -> TokenOut:
    audiences = get_settings().signin_client_ids
    if not audiences:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Google sign-in is not configured on this server")
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token

    try:
        claims = id_token.verify_oauth2_token(body.id_token, google_requests.Request(), audience=audiences)
    except ValueError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Google sign-in failed") from None
    if not claims.get("email_verified"):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Google account email is not verified")

    user = db.scalar(select(User).where(User.google_sub == claims["sub"]))
    if user is None:
        user = db.scalar(select(User).where(User.email == claims["email"].lower()))
        if user is not None and user.google_sub is not None:
            # Same email, different Google identity (e.g. a recycled Workspace address): never re-link.
            raise HTTPException(status.HTTP_409_CONFLICT, "This email is linked to a different Google account")
        if user is not None and user.password_hash is not None:
            # Don't silently merge into a password account; the user must sign in and link.
            raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email exists. Sign in with your password.")
        if user is None:
            user = User(email=claims["email"].lower(), timezone=body.timezone)
            user.preferences = UserPreferences()
            db.add(user)
        user.google_sub = claims["sub"]
        db.commit()
    return _session(user)
