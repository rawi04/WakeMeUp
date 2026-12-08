import { computeWakePlan } from './plan';
import { reconcileAutoAlarm, type AlarmAction, type AlarmChange, type AlarmRecord } from './alarms';
import { addDays, zonedTimeToInstant, type ISODate } from './time';
import type { CalendarEvent, CommuteMode, Routine, TravelEstimate, WakeOverride, WakePlan, WakePreferences } from './types';

/* ------------------------------------------------------------------ ports */
// Platform integrations implement these; the engine never imports a platform SDK.

export interface CalendarPort {
  /** Events overlapping [start, end). Must throw on failure, never return partial data silently. */
  fetchEvents(range: { start: Date; end: Date }): Promise<CalendarEvent[]>;
}

export interface TravelPort {
  /** Minutes from home to `location` arriving by `arriveBy`, or null if unknown. */
  estimate(input: { location: string; mode: CommuteMode; arriveBy: Date }): Promise<number | null>;
}

export type AlarmMechanism = 'native_alarm' | 'notification' | 'none';

export interface AlarmCapability {
  mechanism: AlarmMechanism;
  permission: 'granted' | 'denied' | 'undetermined';
  /**
   * True only when the OS guarantees the alarm rings like a clock alarm
   * (AlarmKit on iOS, AlarmManager.setAlarmClock on Android). A notification
   * is never guaranteed: silent mode / Focus / battery savers can suppress it.
   */
  guaranteed: boolean;
  /** Human-readable explanation shown when not guaranteed or unavailable. */
  detail: string;
}

export interface AlarmPort {
  capability(): Promise<AlarmCapability>;
  /** Returns the platform identifier. Throws on failure. */
  schedule(alarm: { id: string; time: Date; label: string }): Promise<string>;
  cancel(platformId: string): Promise<void>;
}

/* ------------------------------------------------------------------- sync */

export interface SyncDayInput {
  date: ISODate;
  now: Date;
  preferences: WakePreferences;
  routines: Routine[];
  override?: WakeOverride | null;
  manualTravel?: TravelEstimate[];
  existingAlarms: AlarmRecord[];
  autoSchedule: boolean;
  /** Last successfully fetched events for this date, used if the calendar is unreachable. */
  cachedEvents?: CalendarEvent[] | null;
  calendar: CalendarPort;
  alarms: AlarmPort;
  travel?: TravelPort | null;
  newId: () => string;
  significantChangeMinutes?: number;
}

export interface SyncDayResult {
  plan: WakePlan | null;
  events: CalendarEvent[];
  /** Set when the calendar could not be read. */
  calendarError: string | null;
  /** True when the plan was built from cached events. */
  stale: boolean;
  alarms: AlarmRecord[];
  change: AlarmChange | null;
  capability: AlarmCapability;
  /** Per-alarm failures, safe to show to the user. */
  alarmErrors: string[];
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/**
 * One full planning pass for a date: read the calendar, estimate travel,
 * compute the plan, and bring the automatic alarm in line with it.
 *
 * Safety rules:
 * - If the calendar can't be read and nothing is cached, alarms are left
 *   untouched — an empty calendar must never be mistaken for a free morning.
 * - Without alarm permission, nothing is scheduled; records are marked
 *   `requires_permission` so the UI can ask.
 * - Notification-only scheduling is marked `requires_confirmation`.
 */
export async function syncDay(input: SyncDayInput): Promise<SyncDayResult> {
  const { date, preferences: prefs } = input;
  const tz = prefs.timeZone;
  const capability = await input.alarms.capability();

  let events: CalendarEvent[];
  let calendarError: string | null = null;
  let stale = false;
  try {
    events = await input.calendar.fetchEvents({
      start: zonedTimeToInstant(addDays(date, -1), '00:00', tz),
      end: zonedTimeToInstant(addDays(date, 1), '12:00', tz),
    });
  } catch (e) {
    calendarError = errorMessage(e);
    if (!input.cachedEvents) {
      return { plan: null, events: [], calendarError, stale: false, alarms: input.existingAlarms, change: null, capability, alarmErrors: [] };
    }
    events = input.cachedEvents;
    stale = true;
  }

  const travel = [...(input.manualTravel ?? [])];
  if (input.travel) {
    // Estimate travel only for in-person events that need it and have a location.
    const preliminary = computeWakePlan({ date, events, preferences: prefs, routines: input.routines, travel, now: input.now });
    for (const c of preliminary.commitments) {
      if (c.mode !== 'in_person' || !c.location || travel.some((t) => t.eventId === c.eventId)) continue;
      try {
        const minutes = await input.travel.estimate({ location: c.location, mode: prefs.commuteMode, arriveBy: new Date(c.arriveBy) });
        if (minutes !== null && Number.isFinite(minutes) && minutes >= 0) travel.push({ eventId: c.eventId, minutes, source: 'provider' });
      } catch {
        // Routing is best-effort; the engine falls back to the default commute and says so.
      }
    }
  }

  const plan = computeWakePlan({
    date,
    events,
    preferences: prefs,
    routines: input.routines,
    travel,
    override: input.override ?? null,
    now: input.now,
  });

  // A wake-up that has already happened has nothing left to schedule. Without
  // this guard, syncing today after waking would create (and keep retrying) a
  // "failed" alarm on every pass.
  if (new Date(plan.wakeAt) <= input.now) {
    return { plan, events, calendarError, stale, alarms: input.existingAlarms, change: null, capability, alarmErrors: [] };
  }

  const reconciled = reconcileAutoAlarm(input.existingAlarms, plan, {
    autoSchedule: input.autoSchedule,
    significantChangeMinutes: input.significantChangeMinutes,
  });
  const { alarms, errors } = await applyAlarmActions(input.existingAlarms, reconciled.actions, capability, input.alarms, input.newId, input.now);
  // Only report a move that actually happened (the old alarm may have failed to cancel).
  const change = reconciled.change && alarms.find((a) => a.id === reconciled.change?.alarmId)?.time === reconciled.change.to ? reconciled.change : null;
  return { plan, events, calendarError, stale, alarms, change, capability, alarmErrors: errors };
}

function statusAfterSchedule(cap: AlarmCapability): AlarmRecord['status'] {
  return cap.guaranteed ? 'scheduled' : 'requires_confirmation';
}

/** Applies reconcile actions to the platform; returns the new alarm list. */
export async function applyAlarmActions(
  existing: readonly AlarmRecord[],
  actions: readonly AlarmAction[],
  cap: AlarmCapability,
  port: AlarmPort,
  newId: () => string,
  now: Date,
): Promise<{ alarms: AlarmRecord[]; errors: string[] }> {
  const alarms = new Map(existing.map((a) => [a.id, { ...a }]));
  const errors: string[] = [];
  const canSchedule = cap.mechanism !== 'none' && cap.permission === 'granted';

  const scheduleInto = async (record: AlarmRecord) => {
    if (!record.enabled) return;
    if (new Date(record.time) <= now) {
      record.status = 'failed';
      errors.push('The wake-up time has already passed, so no alarm was set.');
      return;
    }
    if (!canSchedule) {
      record.status = 'requires_permission';
      record.platformId = null;
      return;
    }
    try {
      record.platformId = await port.schedule({ id: record.id, time: new Date(record.time), label: record.label ?? 'Wake up' });
      record.status = statusAfterSchedule(cap);
    } catch (e) {
      record.platformId = null;
      record.status = 'failed';
      errors.push(`Couldn't schedule the alarm: ${errorMessage(e)}`);
    }
  };

  const unschedule = async (record: AlarmRecord) => {
    if (!record.platformId) return;
    try {
      await port.cancel(record.platformId);
      record.platformId = null;
    } catch (e) {
      errors.push(`Couldn't remove a previous alarm: ${errorMessage(e)}`);
    }
  };

  for (const action of actions) {
    switch (action.type) {
      case 'create': {
        const record: AlarmRecord = {
          id: newId(),
          date: action.date,
          kind: 'auto',
          time: action.time,
          enabled: true,
          status: 'requires_permission',
          platformId: null,
          planFingerprint: action.fingerprint,
          label: 'Wake up',
        };
        await scheduleInto(record);
        alarms.set(record.id, record);
        break;
      }
      case 'update': {
        const record = alarms.get(action.alarmId);
        if (!record) break;
        await unschedule(record);
        // Don't schedule the new time while the old one is possibly still live:
        // that would ring twice.
        if (record.platformId) break;
        record.time = action.to;
        record.planFingerprint = action.fingerprint;
        if (record.enabled) await scheduleInto(record);
        else record.status = 'disabled';
        break;
      }
      case 'retry': {
        const record = alarms.get(action.alarmId);
        if (!record) break;
        record.planFingerprint = action.fingerprint;
        await scheduleInto(record);
        break;
      }
      case 'cancel': {
        const record = alarms.get(action.alarmId);
        if (!record) break;
        await unschedule(record);
        if (!record.platformId) alarms.delete(record.id);
        break;
      }
    }
  }
  return { alarms: [...alarms.values()], errors };
}
