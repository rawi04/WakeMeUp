"""Initial schema.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-08
"""

import sqlalchemy as sa
from alembic import op

from app.db import UTCDateTime

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def _timestamps() -> list[sa.Column]:
    return [sa.Column("created_at", UTCDateTime(), nullable=False), sa.Column("updated_at", UTCDateTime(), nullable=False)]


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("email", sa.String(320), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(255)),
        sa.Column("google_sub", sa.String(255), unique=True),
        sa.Column("timezone", sa.String(64), nullable=False),
        *_timestamps(),
    )
    op.create_table(
        "user_preferences",
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("default_preparation_time", sa.Integer, nullable=False),
        sa.Column("default_commute_time", sa.Integer, nullable=False),
        sa.Column("commute_mode", sa.String(16), nullable=False),
        sa.Column("safety_buffer", sa.Integer, nullable=False),
        sa.Column("online_preparation_time", sa.Integer, nullable=False),
        sa.Column("target_sleep_duration", sa.Integer, nullable=False),
        sa.Column("sleep_onset_duration", sa.Integer, nullable=False),
        sa.Column("weekday_preferred_wake_time", sa.String(5), nullable=False),
        sa.Column("weekend_preferred_wake_time", sa.String(5), nullable=False),
        sa.Column("auto_schedule", sa.Boolean, nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.CheckConstraint("default_preparation_time BETWEEN 0 AND 1440", name="ck_prefs_prep"),
        sa.CheckConstraint("default_commute_time BETWEEN 0 AND 1440", name="ck_prefs_commute"),
        sa.CheckConstraint("safety_buffer BETWEEN 0 AND 1440", name="ck_prefs_buffer"),
        sa.CheckConstraint("online_preparation_time BETWEEN 0 AND 1440", name="ck_prefs_online"),
        sa.CheckConstraint("target_sleep_duration BETWEEN 0 AND 1440", name="ck_prefs_sleep"),
        sa.CheckConstraint("sleep_onset_duration BETWEEN 0 AND 1440", name="ck_prefs_onset"),
    )
    op.create_table(
        "calendar_connections",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("provider", sa.String(16), nullable=False),
        sa.Column("external_account_id", sa.String(255), nullable=False),
        sa.Column("account_email", sa.String(320)),
        sa.Column("access_token_encrypted", sa.Text),
        sa.Column("refresh_token_encrypted", sa.Text),
        sa.Column("token_expires_at", UTCDateTime()),
        sa.Column("scopes", sa.Text, nullable=False),
        sa.Column("sync_status", sa.String(16), nullable=False),
        sa.Column("last_synced_at", UTCDateTime()),
        *_timestamps(),
        sa.UniqueConstraint("user_id", "provider", "external_account_id", name="uq_connection_account"),
    )
    op.create_index("ix_calendar_connections_user_id", "calendar_connections", ["user_id"])
    op.create_table(
        "calendar_events",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("connection_id", sa.String(36), sa.ForeignKey("calendar_connections.id", ondelete="CASCADE"), nullable=False),
        sa.Column("external_event_id", sa.String(1024), nullable=False),
        sa.Column("calendar_id", sa.String(1024), nullable=False),
        sa.Column("title", sa.Text, nullable=False),
        sa.Column("start_time", UTCDateTime(), nullable=False),
        sa.Column("end_time", UTCDateTime(), nullable=False),
        sa.Column("all_day", sa.Boolean, nullable=False),
        sa.Column("location", sa.Text),
        sa.Column("conference_url", sa.Text),
        sa.Column("is_online", sa.Boolean),
        sa.Column("event_status", sa.String(16), nullable=False),
        sa.Column("updated_at", UTCDateTime(), nullable=False),
        sa.UniqueConstraint("connection_id", "calendar_id", "external_event_id", name="uq_event_external"),
    )
    op.create_index("ix_events_user_start", "calendar_events", ["user_id", "start_time"])
    op.create_table(
        "morning_routines",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("total_duration", sa.Integer, nullable=False),
        sa.Column("is_default", sa.Boolean, nullable=False),
        sa.Column("categories", sa.JSON, nullable=False),
        sa.Column("weekdays", sa.JSON, nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        *_timestamps(),
    )
    op.create_index("ix_morning_routines_user_id", "morning_routines", ["user_id"])
    op.create_table(
        "routine_steps",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("routine_id", sa.String(36), sa.ForeignKey("morning_routines.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("duration", sa.Integer, nullable=False),
        sa.Column("position", sa.Integer, nullable=False),
        sa.UniqueConstraint("routine_id", "position", name="uq_step_position"),
        sa.CheckConstraint("duration BETWEEN 0 AND 600", name="ck_step_duration"),
    )
    op.create_table(
        "wake_up_plans",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("date", sa.Date, nullable=False),
        sa.Column("recommended_wake_time", UTCDateTime(), nullable=False),
        sa.Column("wake_time", UTCDateTime(), nullable=False),
        sa.Column("departure_time", UTCDateTime()),
        sa.Column("bedtime", UTCDateTime(), nullable=False),
        sa.Column("basis", sa.String(16), nullable=False),
        sa.Column("calculation_reason", sa.JSON, nullable=False),
        sa.Column("fingerprint", sa.String(16), nullable=False),
        sa.Column("status", sa.String(16), nullable=False),
        sa.Column("confirmed_at", UTCDateTime()),
        *_timestamps(),
        sa.UniqueConstraint("user_id", "date", name="uq_plan_user_date"),
    )
    op.create_table(
        "alarms",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("wake_up_plan_id", sa.String(36), sa.ForeignKey("wake_up_plans.id", ondelete="SET NULL")),
        sa.Column("date", sa.Date, nullable=False),
        sa.Column("kind", sa.String(8), nullable=False),
        sa.Column("scheduled_time", UTCDateTime(), nullable=False),
        sa.Column("enabled", sa.Boolean, nullable=False),
        sa.Column("platform_alarm_identifier", sa.String(255)),
        sa.Column("status", sa.String(32), nullable=False),
        sa.Column("label", sa.String(120)),
        *_timestamps(),
        sa.CheckConstraint("kind IN ('auto', 'manual')", name="ck_alarm_kind"),
        sa.CheckConstraint("status IN ('scheduled','active','disabled','requires_permission','requires_confirmation','failed')", name="ck_alarm_status"),
    )
    op.create_index(
        "uq_alarm_auto_per_day", "alarms", ["user_id", "date"], unique=True, postgresql_where=sa.text("kind = 'auto'"), sqlite_where=sa.text("kind = 'auto'")
    )
    op.create_index("ix_alarms_user_time", "alarms", ["user_id", "scheduled_time"])


def downgrade() -> None:
    for table in ("alarms", "wake_up_plans", "routine_steps", "morning_routines", "calendar_events", "calendar_connections", "user_preferences", "users"):
        op.drop_table(table)
