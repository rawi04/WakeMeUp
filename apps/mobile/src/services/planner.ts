/**
 * Application service: glues the store, the platform adapters and the engine.
 * React components call these functions; they never compute plans or touch
 * platform alarm APIs themselves.
 *
 * Every operation that reads-then-writes alarms runs through one serial queue
 * so a pull-to-refresh racing an app-foreground sync (or a manual edit) can't
 * create duplicate alarms.
 */
import * as Crypto from 'expo-crypto';
import {
  addDays,
  addMinutes,
  assessSnooze,
  formatDuration,
  isDuplicateAlarm,
  localDate,
  syncDay,
  zonedTimeToInstant,
  type AlarmRecord,
  type ISODate,
  type SnoozeAssessment,
  type SyncDayResult,
  type WallTime,
} from '@rise/engine';
import { useRise } from '@/state/store';
import { createDeviceCalendarPort } from './calendar';
import { cancelInfo, createAlarmPort, isNotificationAlarm, scheduleInfo, systemAlarmsAvailable } from './alarms';
import { createBackendTravelPort } from './api';
import { formatTime } from '@/lib/format';

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
}

let pendingSync: Promise<SyncDayResult[]> | null = null;

/** Plans today and tomorrow. Concurrent callers share one run. */
export function syncUpcoming(): Promise<SyncDayResult[]> {
  if (!pendingSync) {
    pendingSync = serial(run).finally(() => {
      pendingSync = null;
    });
  }
  return pendingSync;
}

async function run(): Promise<SyncDayResult[]> {
  const now = new Date();
  const tz = useRise.getState().preferences.timeZone;
  const today = localDate(now, tz);
  await upgradeNotificationAlarms(now);
  const results: SyncDayResult[] = [];
  for (const date of [today, addDays(today, 1)]) results.push(await syncDate(date, now));
  return results;
}

async function syncDate(date: ISODate, now: Date): Promise<SyncDayResult> {
  const s = useRise.getState();
  const result = await syncDay({
    date,
    now,
    preferences: s.preferences,
    routines: s.routines,
    override: s.overrides[date] ?? null,
    manualTravel: s.manualTravel,
    existingAlarms: s.alarms,
    autoSchedule: s.settings.autoSchedule,
    cachedEvents: s.cachedEvents[date] ?? null,
    calendar: createDeviceCalendarPort(s.selectedCalendarIds, s.annotations),
    alarms: createAlarmPort(),
    travel: createBackendTravelPort(s.settings.homeAddress),
    newId: () => Crypto.randomUUID(),
    significantChangeMinutes: s.settings.significantChangeMinutes,
  });

  const store = useRise.getState();
  store.setAlarms(result.alarms);
  store.recordSync({ date, plan: result.plan, events: result.stale || result.calendarError ? null : result.events, error: result.calendarError });
  for (const message of result.alarmErrors) store.logAlarm({ date, message });

  const tz = store.preferences.timeZone;
  if (result.change) {
    const { from, to, deltaMinutes, significant, userDisabled } = result.change;
    const direction = deltaMinutes > 0 ? 'later' : 'earlier';
    const message = `Wake-up moved ${formatDuration(Math.abs(deltaMinutes))} ${direction}: ${formatTime(from, tz)} → ${formatTime(to, tz)}${userDisabled ? ' (alarm is off)' : ''}`;
    store.logAlarm({ date, message });
    if (significant && store.settings.notifyChanges && new Date(to) > now) {
      const reason = result.plan?.decidingCommitment ? `Because of “${result.plan.decidingCommitment.title}”.` : 'Your calendar changed.';
      await scheduleInfo(`rise-change-${date}`, 'Your wake-up time changed', `${message}. ${reason}`, null).catch(() => undefined);
    }
  }

  if (result.plan) await updateBedtimeReminder(date, result.plan.bedtimeAt, now);
  return result;
}

async function updateBedtimeReminder(date: ISODate, bedtimeAt: string, now: Date) {
  const { settings, preferences } = useRise.getState();
  const id = `rise-bedtime-${date}`;
  const at = addMinutes(new Date(bedtimeAt), -settings.bedtimeReminderLeadMinutes);
  if (!settings.bedtimeReminder || at <= now) {
    await cancelInfo(id);
    return;
  }
  await scheduleInfo(id, 'Wind down', `Bed at ${formatTime(bedtimeAt, preferences.timeZone)} gets you ${formatDuration(preferences.targetSleepMinutes)} of sleep.`, at).catch(() => undefined);
}

/**
 * Once AlarmKit is available and allowed, replaces upcoming alarms that were
 * scheduled as notifications with real system alarms. The new alarm is set
 * before the old notification is removed, so a failure never leaves a gap.
 * Must run inside the serial queue.
 */
async function upgradeNotificationAlarms(now: Date): Promise<void> {
  if (!systemAlarmsAvailable) return;
  const port = createAlarmPort();
  if (!(await port.capability()).guaranteed) return;
  let changed = false;
  const next: AlarmRecord[] = [];
  for (const a of useRise.getState().alarms) {
    if (!a.enabled || !isNotificationAlarm(a.platformId) || new Date(a.time) <= now) {
      next.push(a);
      continue;
    }
    try {
      const platformId = await port.schedule({ id: a.id, time: new Date(a.time), label: a.label ?? 'Wake up' });
      await port.cancel(a.platformId).catch(() => undefined);
      next.push({ ...a, platformId, status: 'scheduled' });
      changed = true;
    } catch {
      next.push(a);
    }
  }
  if (changed) useRise.getState().setAlarms(next);
}

/* ---------------------------------------------------------- manual alarms */

export type AlarmOpResult = { ok: true } | { ok: false; message: string };

async function scheduleRecord(record: AlarmRecord): Promise<AlarmRecord> {
  const port = createAlarmPort();
  const cap = await port.capability();
  if (cap.permission !== 'granted') return { ...record, status: 'requires_permission', platformId: null };
  try {
    const platformId = await port.schedule({ id: record.id, time: new Date(record.time), label: record.label ?? 'Wake up' });
    return { ...record, platformId, status: cap.guaranteed ? 'scheduled' : 'requires_confirmation' };
  } catch {
    return { ...record, platformId: null, status: 'failed' };
  }
}

export function addManualAlarm(date: ISODate, time: WallTime, label: string): Promise<AlarmOpResult> {
  return serial(async () => {
    const { alarms, preferences, setAlarms, logAlarm } = useRise.getState();
    const at = zonedTimeToInstant(date, time, preferences.timeZone);
    if (at <= new Date()) return { ok: false, message: 'That time has already passed.' };
    if (isDuplicateAlarm(alarms, at.toISOString())) return { ok: false, message: 'You already have an alarm at that time.' };
    const record = await scheduleRecord({
      id: Crypto.randomUUID(),
      date,
      kind: 'manual',
      time: at.toISOString(),
      enabled: true,
      status: 'requires_permission',
      platformId: null,
      planFingerprint: null,
      label: label.trim() || 'Alarm',
    });
    setAlarms([...useRise.getState().alarms, record]);
    logAlarm({ date, message: `Manual alarm added for ${formatTime(record.time, preferences.timeZone)}` });
    return record.status === 'failed' ? { ok: false, message: 'The system refused to schedule this alarm.' } : { ok: true };
  });
}

export function setAlarmEnabled(id: string, enabled: boolean): Promise<AlarmOpResult> {
  return serial(async () => {
    const { alarms, setAlarms, logAlarm, preferences } = useRise.getState();
    const record = alarms.find((a) => a.id === id);
    if (!record) return { ok: false, message: 'Alarm not found.' };
    let next: AlarmRecord;
    if (!enabled) {
      if (record.platformId) await createAlarmPort().cancel(record.platformId).catch(() => undefined);
      next = { ...record, enabled: false, status: 'disabled', platformId: null };
    } else {
      if (new Date(record.time) <= new Date()) return { ok: false, message: 'This alarm time has passed.' };
      next = await scheduleRecord({ ...record, enabled: true });
    }
    setAlarms(useRise.getState().alarms.map((a) => (a.id === id ? next : a)));
    logAlarm({ date: record.date, message: `${record.kind === 'auto' ? 'Wake-up' : 'Manual'} alarm for ${formatTime(record.time, preferences.timeZone)} turned ${enabled ? 'on' : 'off'}` });
    return { ok: true };
  });
}

export function deleteAlarm(id: string): Promise<AlarmOpResult> {
  return serial(async () => {
    const { alarms, setAlarms } = useRise.getState();
    const record = alarms.find((a) => a.id === id);
    if (!record) return { ok: true };
    if (record.platformId) await createAlarmPort().cancel(record.platformId).catch(() => undefined);
    setAlarms(alarms.filter((a) => a.id !== id));
    return { ok: true };
  });
}

/** Re-attempts every enabled alarm that isn't scheduled (after permissions change). */
export function retryAlarms(): Promise<void> {
  return serial(async () => {
    const now = new Date();
    const updated: AlarmRecord[] = [];
    for (const a of useRise.getState().alarms) {
      const needs = a.enabled && new Date(a.time) > now && (a.status === 'failed' || a.status === 'requires_permission');
      updated.push(needs ? await scheduleRecord(a) : a);
    }
    useRise.getState().setAlarms(updated);
    await upgradeNotificationAlarms(now);
  });
}

/* ------------------------------------------------------------ smart snooze */

export function snoozeOptions(now: Date, minutes: number[]): { minutes: number; assessment: SnoozeAssessment }[] {
  const { plans, preferences } = useRise.getState();
  const plan = plans[localDate(now, preferences.timeZone)];
  const c = plan?.decidingCommitment ?? null;
  return minutes.map((m) => ({
    minutes: m,
    assessment: assessSnooze({
      now,
      snoozeMinutes: m,
      departAt: c?.departAt ?? null,
      commitmentStart: c?.start ?? null,
      commitmentTitle: c?.title ?? null,
      prepMinutes: c?.prepMinutes ?? preferences.defaultPrepMinutes,
    }),
  }));
}

/** Schedules a one-off snooze reminder. The planned wake-up alarm itself is untouched. */
export function snooze(minutes: number, message: string): Promise<AlarmOpResult> {
  return serial(async () => {
    const port = createAlarmPort();
    const cap = await port.capability();
    if (cap.permission !== 'granted') return { ok: false, message: 'Rise isn’t allowed to set alarms, so it can’t snooze.' };
    const now = new Date();
    try {
      await port.schedule({ id: `snooze-${Crypto.randomUUID()}`, time: addMinutes(now, minutes), label: 'Snooze over' });
    } catch {
      return { ok: false, message: 'The system refused to schedule the snooze.' };
    }
    useRise.getState().logAlarm({ date: localDate(now, useRise.getState().preferences.timeZone), message: `Snoozed ${minutes} min. ${message}` });
    return { ok: true };
  });
}
