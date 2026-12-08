"""API request/response models. Inputs are validated here, before touching the database."""

from datetime import date, datetime
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, EmailStr, Field

WallTime = Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$", examples=["07:30"])]
Minutes = Annotated[int, Field(ge=0, le=1440)]
CommuteMode = Literal["walking", "cycling", "transit", "driving"]
AlarmStatus = Literal["scheduled", "active", "disabled", "requires_permission", "requires_confirmation", "failed"]


def _valid_tz(value: str) -> str:
    try:
        ZoneInfo(value)
    except (ZoneInfoNotFoundError, ValueError) as e:
        raise ValueError(f"Unknown time zone: {value}") from e
    return value


TimeZone = Annotated[str, Field(max_length=64), AfterValidator(_valid_tz)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", from_attributes=True)


# ---------------------------------------------------------------- auth
class RegisterIn(Strict):
    email: EmailStr
    password: Annotated[str, Field(min_length=10, max_length=256)]
    timezone: TimeZone = "UTC"


class LoginIn(Strict):
    email: EmailStr
    password: Annotated[str, Field(max_length=256)]


class GoogleSignInIn(Strict):
    id_token: Annotated[str, Field(max_length=8192)]
    timezone: TimeZone = "UTC"


class UserOut(Strict):
    id: str
    email: str
    timezone: str


class TokenOut(Strict):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut


class UserPatch(Strict):
    timezone: TimeZone


# ---------------------------------------------------------- preferences
class PreferencesIO(Strict):
    default_preparation_time: Minutes = 45
    default_commute_time: Minutes = 30
    commute_mode: CommuteMode = "transit"
    safety_buffer: Minutes = 10
    online_preparation_time: Minutes = 20
    target_sleep_duration: Minutes = 480
    sleep_onset_duration: Minutes = 15
    weekday_preferred_wake_time: WallTime = "08:00"
    weekend_preferred_wake_time: WallTime = "09:30"
    auto_schedule: bool = True


# -------------------------------------------------------------- routines
class RoutineStepIO(Strict):
    name: Annotated[str, Field(min_length=1, max_length=120)]
    duration: Annotated[int, Field(ge=0, le=600)]


class RoutineIn(Strict):
    name: Annotated[str, Field(min_length=1, max_length=120)]
    steps: Annotated[list[RoutineStepIO], Field(min_length=1, max_length=50)]
    categories: Annotated[list[Annotated[str, Field(min_length=1, max_length=40)]], Field(max_length=20)] = []
    weekdays: Annotated[list[Annotated[int, Field(ge=0, le=6)]], Field(max_length=7)] = []
    is_default: bool = False


class RoutineOut(Strict):
    id: str
    name: str
    total_duration: int
    is_default: bool
    categories: list[str]
    weekdays: list[int]
    steps: list[RoutineStepIO]


# ----------------------------------------------------------------- plans
class ExplanationStepIO(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["commitment", "buffer", "travel", "prep", "wake", "preferred", "override", "bedtime"]
    label: Annotated[str, Field(max_length=500)]
    minutes: int | None = None
    at: AwareDatetime
    source: str | None = None


class PlanIn(Strict):
    """A plan computed on-device by @rise/engine. The server stores, it doesn't recompute."""

    recommended_wake_time: AwareDatetime
    wake_time: AwareDatetime
    departure_time: AwareDatetime | None = None
    bedtime: AwareDatetime
    basis: Literal["commitment", "preferred", "override"]
    calculation_reason: Annotated[list[ExplanationStepIO], Field(max_length=20)]
    fingerprint: Annotated[str, Field(pattern=r"^[0-9a-f]{8}$")]


class PlanOut(Strict):
    id: str
    date: date
    recommended_wake_time: datetime
    wake_time: datetime
    departure_time: datetime | None
    bedtime: datetime
    basis: str
    calculation_reason: list[dict]
    fingerprint: str
    status: str
    confirmed_at: datetime | None


# ---------------------------------------------------------------- alarms
class AlarmIn(Strict):
    date: date
    kind: Literal["auto", "manual"]
    scheduled_time: AwareDatetime
    enabled: bool = True
    status: AlarmStatus
    platform_alarm_identifier: Annotated[str | None, Field(max_length=255)] = None
    label: Annotated[str | None, Field(max_length=120)] = None


class AlarmOut(Strict):
    id: str
    date: date
    kind: str
    scheduled_time: datetime
    enabled: bool
    status: str
    platform_alarm_identifier: str | None
    label: str | None
    wake_up_plan_id: str | None


# ---------------------------------------------------------- integrations
class GoogleConnectIn(Strict):
    code: Annotated[str, Field(max_length=2048)]
    redirect_uri: Annotated[str, Field(max_length=2048)]
    code_verifier: Annotated[str, Field(min_length=43, max_length=128)]


class ConnectionOut(Strict):
    """Deliberately excludes every token field."""

    id: str
    provider: str
    account_email: str | None
    sync_status: str
    last_synced_at: datetime | None
    scopes: str


class EngineEvent(BaseModel):
    """Same shape as @rise/engine's CalendarEvent."""

    id: str
    calendarId: str
    title: str
    start: str
    end: str
    allDay: bool
    location: str | None
    conferenceUrl: str | None
    isOnline: bool | None
    status: Literal["confirmed", "tentative", "cancelled"]


class TravelIn(Strict):
    origin: Annotated[str, Field(min_length=3, max_length=300)]
    destination: Annotated[str, Field(min_length=3, max_length=300)]
    mode: CommuteMode
    arrive_by: AwareDatetime


class TravelOut(Strict):
    minutes: int | None
    source: Literal["google_routes"] = "google_routes"
