"""Routines, wake-up plans and alarms. All queries are scoped to the current user;
other users' resources answer 404, never 403, so their existence isn't revealed."""

from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import Alarm, MorningRoutine, RoutineStep, WakeUpPlan
from app.schemas import AlarmIn, AlarmOut, PlanIn, PlanOut, RoutineIn, RoutineOut, RoutineStepIO
from app.security import CurrentUser

router = APIRouter(tags=["planning"])
DB = Annotated[Session, Depends(get_db)]
AlarmId = Annotated[str, Path(min_length=1, max_length=36, pattern=r"^[A-Za-z0-9-]+$")]


# --------------------------------------------------------------- routines
def routine_out(r: MorningRoutine) -> RoutineOut:
    return RoutineOut(
        id=r.id,
        name=r.name,
        total_duration=r.total_duration,
        is_default=r.is_default,
        categories=list(r.categories),
        weekdays=list(r.weekdays),
        steps=[RoutineStepIO(name=s.name, duration=s.duration) for s in r.steps],
    )


def _owned_routine(db: Session, user_id: str, routine_id: str) -> MorningRoutine:
    r = db.scalar(select(MorningRoutine).where(MorningRoutine.id == routine_id, MorningRoutine.user_id == user_id))
    if r is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Routine not found")
    return r


def _apply_routine(db: Session, r: MorningRoutine, body: RoutineIn) -> None:
    r.name = body.name.strip()
    r.categories = sorted({c.strip().lower() for c in body.categories})
    r.weekdays = sorted(set(body.weekdays))
    r.is_default = body.is_default
    r.total_duration = sum(s.duration for s in body.steps)
    r.steps.clear()
    db.flush()  # remove old steps before re-inserting positions (unique constraint)
    r.steps.extend(RoutineStep(name=s.name.strip(), duration=s.duration, position=i) for i, s in enumerate(body.steps))
    if body.is_default:
        for other in db.scalars(select(MorningRoutine).where(MorningRoutine.user_id == r.user_id, MorningRoutine.id != r.id, MorningRoutine.is_default.is_(True))):
            other.is_default = False


@router.get("/routines", response_model=list[RoutineOut])
def list_routines(user: CurrentUser) -> list[RoutineOut]:
    return [routine_out(r) for r in user.routines]


@router.post("/routines", response_model=RoutineOut, status_code=status.HTTP_201_CREATED)
def create_routine(body: RoutineIn, user: CurrentUser, db: DB) -> RoutineOut:
    r = MorningRoutine(user_id=user.id, name=body.name, position=len(user.routines))
    db.add(r)
    db.flush()
    _apply_routine(db, r, body)
    db.commit()
    return routine_out(r)


@router.put("/routines/{routine_id}", response_model=RoutineOut)
def update_routine(routine_id: str, body: RoutineIn, user: CurrentUser, db: DB) -> RoutineOut:
    r = _owned_routine(db, user.id, routine_id)
    _apply_routine(db, r, body)
    db.commit()
    return routine_out(r)


@router.delete("/routines/{routine_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_routine(routine_id: str, user: CurrentUser, db: DB) -> Response:
    db.delete(_owned_routine(db, user.id, routine_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ------------------------------------------------------------------ plans
@router.get("/plans", response_model=list[PlanOut])
def list_plans(user: CurrentUser, db: DB, start: Annotated[date, Query(alias="from")], end: Annotated[date, Query(alias="to")]) -> list[WakeUpPlan]:
    if (end - start).days > 366 or end < start:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Range must be 0–366 days")
    return list(db.scalars(select(WakeUpPlan).where(WakeUpPlan.user_id == user.id, WakeUpPlan.date >= start, WakeUpPlan.date <= end).order_by(WakeUpPlan.date)))


@router.put("/plans/{plan_date}", response_model=PlanOut)
def upsert_plan(plan_date: date, body: PlanIn, user: CurrentUser, db: DB) -> WakeUpPlan:
    plan = db.scalar(select(WakeUpPlan).where(WakeUpPlan.user_id == user.id, WakeUpPlan.date == plan_date))
    if plan is None:
        plan = WakeUpPlan(user_id=user.id, date=plan_date)
        db.add(plan)
    elif plan.fingerprint != body.fingerprint:
        # The decision changed: a previous confirmation no longer applies.
        plan.status, plan.confirmed_at = "planned", None
    data = body.model_dump()
    data["calculation_reason"] = [s.model_dump(mode="json") for s in body.calculation_reason]
    for k, v in data.items():
        setattr(plan, k, v)
    db.commit()
    return plan


@router.post("/plans/{plan_date}/confirm", response_model=PlanOut)
def confirm_plan(plan_date: date, user: CurrentUser, db: DB) -> WakeUpPlan:
    plan = db.scalar(select(WakeUpPlan).where(WakeUpPlan.user_id == user.id, WakeUpPlan.date == plan_date))
    if plan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Plan not found")
    plan.status, plan.confirmed_at = "confirmed", datetime.now(UTC)
    db.commit()
    return plan


# ----------------------------------------------------------------- alarms
@router.get("/alarms", response_model=list[AlarmOut])
def list_alarms(user: CurrentUser, db: DB) -> list[Alarm]:
    return list(db.scalars(select(Alarm).where(Alarm.user_id == user.id).order_by(Alarm.scheduled_time)))


@router.put("/alarms/{alarm_id}", response_model=AlarmOut)
def upsert_alarm(alarm_id: AlarmId, body: AlarmIn, user: CurrentUser, db: DB) -> Alarm:
    """Client-generated IDs make retries idempotent. A second automatic alarm
    for the same day is rejected by a unique index (409)."""
    alarm = db.get(Alarm, alarm_id)
    if alarm is not None and alarm.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alarm not found")
    if alarm is None:
        alarm = Alarm(id=alarm_id, user_id=user.id)
        db.add(alarm)
    for k, v in body.model_dump().items():
        setattr(alarm, k, v)
    alarm.wake_up_plan_id = (
        db.scalar(select(WakeUpPlan.id).where(WakeUpPlan.user_id == user.id, WakeUpPlan.date == body.date)) if body.kind == "auto" else None
    )
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "An automatic alarm already exists for this day") from None
    return alarm


@router.delete("/alarms/{alarm_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_alarm(alarm_id: AlarmId, user: CurrentUser, db: DB) -> Response:
    alarm = db.scalar(select(Alarm).where(Alarm.id == alarm_id, Alarm.user_id == user.id))
    if alarm is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Alarm not found")
    db.delete(alarm)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
