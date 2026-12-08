"""Relational data model.

Every user-owned table carries ``user_id`` with ON DELETE CASCADE so deleting
an account removes all of the user's data in one statement.
"""

import uuid
from datetime import date, datetime

from sqlalchemy import JSON, Boolean, CheckConstraint, Date, ForeignKey, Index, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base, UTCDateTime, utcnow


def _uuid() -> str:
    return str(uuid.uuid4())


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow, onupdate=utcnow, nullable=False)


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True)
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC")

    preferences: Mapped["UserPreferences | None"] = relationship(back_populates="user", cascade="all, delete-orphan", passive_deletes=True, uselist=False)
    routines: Mapped[list["MorningRoutine"]] = relationship(cascade="all, delete-orphan", passive_deletes=True, order_by="MorningRoutine.position")


class UserPreferences(Base):
    __tablename__ = "user_preferences"
    __table_args__ = (
        CheckConstraint("default_preparation_time BETWEEN 0 AND 1440", name="ck_prefs_prep"),
        CheckConstraint("default_commute_time BETWEEN 0 AND 1440", name="ck_prefs_commute"),
        CheckConstraint("safety_buffer BETWEEN 0 AND 1440", name="ck_prefs_buffer"),
        CheckConstraint("online_preparation_time BETWEEN 0 AND 1440", name="ck_prefs_online"),
        CheckConstraint("target_sleep_duration BETWEEN 0 AND 1440", name="ck_prefs_sleep"),
        CheckConstraint("sleep_onset_duration BETWEEN 0 AND 1440", name="ck_prefs_onset"),
    )

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    default_preparation_time: Mapped[int] = mapped_column(Integer, nullable=False, default=45)
    default_commute_time: Mapped[int] = mapped_column(Integer, nullable=False, default=30)
    commute_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="transit")
    safety_buffer: Mapped[int] = mapped_column(Integer, nullable=False, default=10)
    online_preparation_time: Mapped[int] = mapped_column(Integer, nullable=False, default=20)
    target_sleep_duration: Mapped[int] = mapped_column(Integer, nullable=False, default=480)
    sleep_onset_duration: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    weekday_preferred_wake_time: Mapped[str] = mapped_column(String(5), nullable=False, default="08:00")
    weekend_preferred_wake_time: Mapped[str] = mapped_column(String(5), nullable=False, default="09:30")
    auto_schedule: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow, onupdate=utcnow, nullable=False)

    user: Mapped[User] = relationship(back_populates="preferences")


class CalendarConnection(TimestampMixin, Base):
    __tablename__ = "calendar_connections"
    __table_args__ = (UniqueConstraint("user_id", "provider", "external_account_id", name="uq_connection_account"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    provider: Mapped[str] = mapped_column(String(16), nullable=False)
    external_account_id: Mapped[str] = mapped_column(String(255), nullable=False)
    account_email: Mapped[str | None] = mapped_column(String(320))
    # Fernet ciphertext. Never returned by the API, never logged.
    access_token_encrypted: Mapped[str | None] = mapped_column(Text)
    refresh_token_encrypted: Mapped[str | None] = mapped_column(Text)
    token_expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime())
    scopes: Mapped[str] = mapped_column(Text, nullable=False, default="")
    sync_status: Mapped[str] = mapped_column(String(16), nullable=False, default="ok")
    last_synced_at: Mapped[datetime | None] = mapped_column(UTCDateTime())


class CalendarEvent(Base):
    """Server-side cache of provider events (Google). Device calendars are never uploaded."""

    __tablename__ = "calendar_events"
    __table_args__ = (
        UniqueConstraint("connection_id", "calendar_id", "external_event_id", name="uq_event_external"),
        Index("ix_events_user_start", "user_id", "start_time"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    connection_id: Mapped[str] = mapped_column(ForeignKey("calendar_connections.id", ondelete="CASCADE"), nullable=False)
    external_event_id: Mapped[str] = mapped_column(String(1024), nullable=False)
    calendar_id: Mapped[str] = mapped_column(String(1024), nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False, default="")
    start_time: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    end_time: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    all_day: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    location: Mapped[str | None] = mapped_column(Text)
    conference_url: Mapped[str | None] = mapped_column(Text)
    is_online: Mapped[bool | None] = mapped_column(Boolean)
    event_status: Mapped[str] = mapped_column(String(16), nullable=False, default="confirmed")
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime(), default=utcnow, onupdate=utcnow, nullable=False)


class MorningRoutine(TimestampMixin, Base):
    __tablename__ = "morning_routines"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    total_duration: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    categories: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    weekdays: Mapped[list[int]] = mapped_column(JSON, nullable=False, default=list)
    position: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    steps: Mapped[list["RoutineStep"]] = relationship(cascade="all, delete-orphan", passive_deletes=True, order_by="RoutineStep.position")


class RoutineStep(Base):
    __tablename__ = "routine_steps"
    __table_args__ = (
        UniqueConstraint("routine_id", "position", name="uq_step_position"),
        CheckConstraint("duration BETWEEN 0 AND 600", name="ck_step_duration"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    routine_id: Mapped[str] = mapped_column(ForeignKey("morning_routines.id", ondelete="CASCADE"), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    duration: Mapped[int] = mapped_column(Integer, nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)


class WakeUpPlan(TimestampMixin, Base):
    __tablename__ = "wake_up_plans"
    __table_args__ = (UniqueConstraint("user_id", "date", name="uq_plan_user_date"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    date: Mapped[date] = mapped_column(Date, nullable=False)
    recommended_wake_time: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    wake_time: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    departure_time: Mapped[datetime | None] = mapped_column(UTCDateTime())
    bedtime: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    basis: Mapped[str] = mapped_column(String(16), nullable=False)
    # The engine's explanation steps, so the reasoning survives with the plan.
    calculation_reason: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list)
    fingerprint: Mapped[str] = mapped_column(String(16), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="planned")
    confirmed_at: Mapped[datetime | None] = mapped_column(UTCDateTime())


ALARM_STATUSES = ("scheduled", "active", "disabled", "requires_permission", "requires_confirmation", "failed")


class Alarm(TimestampMixin, Base):
    __tablename__ = "alarms"
    __table_args__ = (
        CheckConstraint("kind IN ('auto', 'manual')", name="ck_alarm_kind"),
        CheckConstraint("status IN ('scheduled','active','disabled','requires_permission','requires_confirmation','failed')", name="ck_alarm_status"),
        # Duplicate prevention at the database level: one automatic alarm per user per day.
        Index("uq_alarm_auto_per_day", "user_id", "date", unique=True, postgresql_where=text("kind = 'auto'"), sqlite_where=text("kind = 'auto'")),
        Index("ix_alarms_user_time", "user_id", "scheduled_time"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    wake_up_plan_id: Mapped[str | None] = mapped_column(ForeignKey("wake_up_plans.id", ondelete="SET NULL"))
    date: Mapped[date] = mapped_column(Date, nullable=False)
    kind: Mapped[str] = mapped_column(String(8), nullable=False)
    scheduled_time: Mapped[datetime] = mapped_column(UTCDateTime(), nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    platform_alarm_identifier: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    label: Mapped[str | None] = mapped_column(String(120))
