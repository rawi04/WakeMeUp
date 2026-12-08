import { describe, expect, it, vi } from 'vitest';
import {
  assessSnooze,
  computeWakePlan,
  isDuplicateAlarm,
  reconcileAutoAlarm,
  sleepConsistency,
  syncDay,
  type AlarmCapability,
  type AlarmPort,
  type AlarmRecord,
  type CalendarEvent,
  type WakePreferences,
} from '../src';

const prefs: WakePreferences = {
  timeZone: 'Europe/London',
  defaultPrepMinutes: 40,
  defaultCommuteMinutes: 25,
  commuteMode: 'walking',
  safetyBufferMinutes: 15,
  onlinePrepMinutes: 20,
  targetSleepMinutes: 480,
  sleepOnsetMinutes: 15,
  weekdayPreferredWake: '10:00',
  weekendPreferredWake: '10:00',
};
const DATE = '2026-01-14';
const NOW = new Date('2026-01-13T20:00:00Z');
const call = (start: string): CalendarEvent => ({ id: 'm', calendarId: 'c', title: 'Standup', start, end: start.replace('T09', 'T10'), status: 'confirmed', isOnline: true });
const planAt = (start: string) => computeWakePlan({ date: DATE, events: [call(start)], preferences: prefs, routines: [], now: NOW });

const auto = (over: Partial<AlarmRecord>): AlarmRecord => ({
  id: 'a1', date: DATE, kind: 'auto', time: '2026-01-14T08:25:00.000Z', enabled: true, status: 'scheduled', platformId: 'p1', planFingerprint: null, ...over,
});

describe('reconcileAutoAlarm', () => {
  const plan = planAt('2026-01-14T09:00:00Z'); // wake 08:25

  it('creates one alarm when none exists', () => {
    const r = reconcileAutoAlarm([], plan, { autoSchedule: true });
    expect(r.actions).toEqual([{ type: 'create', date: DATE, time: plan.wakeAt, fingerprint: plan.fingerprint }]);
  });

  it('17. prevents duplicates: keeps the best auto alarm and cancels the rest', () => {
    const r = reconcileAutoAlarm(
      [auto({ id: 'b', enabled: false, status: 'disabled' }), auto({ id: 'a' }), auto({ id: 'c', status: 'failed' })],
      plan,
      { autoSchedule: true },
    );
    expect(r.actions).toEqual([
      { type: 'cancel', alarmId: 'c', reason: 'duplicate' },
      { type: 'cancel', alarmId: 'b', reason: 'duplicate' },
    ]);
  });

  it('does nothing when already in sync; never touches manual alarms or other dates', () => {
    const r = reconcileAutoAlarm([auto({}), auto({ id: 'm', kind: 'manual' }), auto({ id: 'o', date: '2026-01-15' })], plan, { autoSchedule: true });
    expect(r).toEqual({ actions: [], change: null });
  });

  it('updates on reschedule and reports whether the change is significant', () => {
    const later = planAt('2026-01-14T09:30:00Z');
    const r = reconcileAutoAlarm([auto({})], later, { autoSchedule: true });
    expect(r.actions[0]).toMatchObject({ type: 'update', alarmId: 'a1', to: later.wakeAt });
    expect(r.change).toMatchObject({ deltaMinutes: 30, significant: true, userDisabled: false });
    const tiny = computeWakePlan({ date: DATE, events: [call('2026-01-14T09:05:00Z')], preferences: prefs, routines: [], now: NOW });
    expect(reconcileAutoAlarm([auto({})], tiny, { autoSchedule: true }).change?.significant).toBe(false);
  });

  it('reports user-disabled alarms instead of silently re-enabling them', () => {
    const later = planAt('2026-01-14T09:30:00Z');
    const r = reconcileAutoAlarm([auto({ enabled: false, status: 'disabled' })], later, { autoSchedule: true });
    expect(r.change?.userDisabled).toBe(true);
  });

  it('retries failed or permission-blocked alarms at the same time', () => {
    expect(reconcileAutoAlarm([auto({ status: 'failed' })], plan, { autoSchedule: true }).actions[0]?.type).toBe('retry');
  });

  it('cancels the automatic alarm when auto-scheduling is turned off', () => {
    expect(reconcileAutoAlarm([auto({})], plan, { autoSchedule: false }).actions).toEqual([{ type: 'cancel', alarmId: 'a1', reason: 'auto_scheduling_off' }]);
  });

  it('detects duplicate manual alarms at the same minute', () => {
    expect(isDuplicateAlarm([auto({})], '2026-01-14T08:25:30.000Z')).toBe(true);
    expect(isDuplicateAlarm([auto({ enabled: false })], '2026-01-14T08:25:00.000Z')).toBe(false);
  });
});

function fakePort(cap: Partial<AlarmCapability> = {}, fail = false) {
  let i = 0;
  const port: AlarmPort & { scheduled: Map<string, Date> } = {
    scheduled: new Map(),
    capability: async () => ({ mechanism: 'native_alarm', permission: 'granted', guaranteed: true, detail: '', ...cap }),
    schedule: vi.fn(async ({ time }) => {
      if (fail) throw new Error('OS refused');
      const id = `p${++i}`;
      port.scheduled.set(id, time);
      return id;
    }),
    cancel: vi.fn(async (id: string) => {
      port.scheduled.delete(id);
    }),
  };
  return port;
}

describe('syncDay', () => {
  let id = 0;
  const base = (over: Partial<Parameters<typeof syncDay>[0]> = {}) =>
    syncDay({
      date: DATE,
      now: NOW,
      preferences: prefs,
      routines: [],
      existingAlarms: [],
      autoSchedule: true,
      calendar: { fetchEvents: async () => [call('2026-01-14T09:00:00Z')] },
      alarms: fakePort(),
      newId: () => `id${++id}`,
      ...over,
    });

  it('schedules exactly one guaranteed alarm and is idempotent on re-run', async () => {
    const port = fakePort();
    const first = await base({ alarms: port });
    expect(first.alarms).toHaveLength(1);
    expect(first.alarms[0]).toMatchObject({ status: 'scheduled', time: '2026-01-14T08:25:00.000Z' });
    const second = await base({ alarms: port, existingAlarms: first.alarms });
    expect(second.alarms).toEqual(first.alarms);
    expect(port.scheduled.size).toBe(1);
  });

  it('moves the platform alarm when an event is rescheduled (no duplicate left behind)', async () => {
    const port = fakePort();
    const first = await base({ alarms: port });
    const moved = await base({ alarms: port, existingAlarms: first.alarms, calendar: { fetchEvents: async () => [call('2026-01-14T09:30:00Z')] } });
    expect(port.scheduled.size).toBe(1);
    expect(moved.alarms[0]?.time).toBe('2026-01-14T08:55:00.000Z');
    expect(moved.change?.deltaMinutes).toBe(30);
  });

  it('14. calendar sync failure without cache leaves alarms untouched', async () => {
    const existing = [auto({})];
    const port = fakePort();
    const r = await base({ alarms: port, existingAlarms: existing, calendar: { fetchEvents: async () => { throw new Error('Network down'); } } });
    expect(r.plan).toBeNull();
    expect(r.calendarError).toBe('Network down');
    expect(r.alarms).toBe(existing);
    expect(port.schedule).not.toHaveBeenCalled();
  });

  it('14b. calendar sync failure with cached events plans from cache and marks it stale', async () => {
    const r = await base({ cachedEvents: [call('2026-01-14T09:00:00Z')], calendar: { fetchEvents: async () => { throw new Error('offline'); } } });
    expect(r.stale).toBe(true);
    expect(r.plan?.basis).toBe('commitment');
  });

  it('15. alarm permission denied → nothing scheduled, alarm marked requires_permission', async () => {
    const port = fakePort({ permission: 'denied' });
    const r = await base({ alarms: port });
    expect(port.schedule).not.toHaveBeenCalled();
    expect(r.alarms[0]?.status).toBe('requires_permission');
  });

  it('16. scheduling failure is recorded as failed with a readable error', async () => {
    const r = await base({ alarms: fakePort({}, true) });
    expect(r.alarms[0]?.status).toBe('failed');
    expect(r.alarmErrors[0]).toMatch(/OS refused/);
  });

  it('notification-only scheduling is never presented as a guaranteed alarm', async () => {
    const r = await base({ alarms: fakePort({ mechanism: 'notification', guaranteed: false }) });
    expect(r.alarms[0]?.status).toBe('requires_confirmation');
  });

  it('does not create or retry alarms for a wake-up that has already passed', async () => {
    const port = fakePort();
    const afterWake = new Date('2026-01-14T12:00:00Z');
    const r = await base({ alarms: port, now: afterWake });
    expect(r.plan?.wakeAt).toBe('2026-01-14T08:25:00.000Z');
    expect(r.alarms).toEqual([]);
    expect(r.alarmErrors).toEqual([]);
    expect(port.schedule).not.toHaveBeenCalled();
  });

  it('does not report a move when the old platform alarm could not be cancelled', async () => {
    const port = fakePort();
    const first = await base({ alarms: port });
    port.cancel = vi.fn(async () => {
      throw new Error('busy');
    });
    const moved = await base({ alarms: port, existingAlarms: first.alarms, calendar: { fetchEvents: async () => [call('2026-01-14T09:30:00Z')] } });
    expect(moved.change).toBeNull();
    expect(moved.alarms[0]?.time).toBe('2026-01-14T08:25:00.000Z');
    expect(moved.alarmErrors[0]).toMatch(/busy/);
  });

  it('uses travel estimates for in-person events and falls back when routing fails', async () => {
    const event: CalendarEvent = { id: 'lec', calendarId: 'c', title: 'Lecture', start: '2026-01-14T09:00:00Z', end: '2026-01-14T10:00:00Z', status: 'confirmed', location: 'Campus' };
    const ok = await base({ calendar: { fetchEvents: async () => [event] }, travel: { estimate: async () => 50 } });
    expect(ok.plan?.decidingCommitment).toMatchObject({ travelMinutes: 50, travelSource: 'provider' });
    const broken = await base({ calendar: { fetchEvents: async () => [event] }, travel: { estimate: async () => { throw new Error('quota'); } } });
    expect(broken.plan?.decidingCommitment?.travelSource).toBe('default');
  });
});

describe('assessSnooze', () => {
  const now = new Date('2026-01-14T07:30:00Z');
  it('matches the spec example: leave in 40 min, snooze 10 → 30 min remaining', () => {
    const r = assessSnooze({ now, snoozeMinutes: 10, departAt: '2026-01-14T08:10:00Z', commitmentStart: null, prepMinutes: 20 });
    expect(r.minutesRemaining).toBe(30);
    expect(r.message).toBe('You have 30 min remaining before you need to leave.');
    expect(r.risk).toBe('ok');
    expect(r.maxSafeSnoozeMinutes).toBe(20);
  });
  it('warns when the snooze puts the commitment at risk or makes the user late', () => {
    expect(assessSnooze({ now, snoozeMinutes: 10, departAt: '2026-01-14T08:10:00Z', commitmentStart: null, prepMinutes: 35 }).risk).toBe('at_risk');
    expect(assessSnooze({ now, snoozeMinutes: 45, departAt: '2026-01-14T08:10:00Z', commitmentStart: null, prepMinutes: 10 }).risk).toBe('late');
    expect(assessSnooze({ now, snoozeMinutes: 10, departAt: '2026-01-14T08:10:00Z', commitmentStart: null, prepMinutes: 25 }).risk).toBe('tight');
  });
  it('is relaxed when nothing is scheduled', () => {
    expect(assessSnooze({ now, snoozeMinutes: 10, departAt: null, commitmentStart: null, prepMinutes: 20 }).risk).toBe('none');
  });
});

describe('sleepConsistency', () => {
  it('treats bedtimes around midnight as close together', () => {
    const r = sleepConsistency(['2026-01-10T23:50:00Z', '2026-01-12T00:10:00Z', '2026-01-12T23:55:00Z', '2026-01-14T00:05:00Z'], 'Europe/London');
    expect(r?.spreadMinutes).toBeLessThan(15);
    expect(['23:59', '00:00', '00:01', '23:58']).toContain(r?.averageBedtime);
    expect(r?.score).toBeGreaterThan(80);
  });
  it('needs at least two nights', () => {
    expect(sleepConsistency(['2026-01-10T23:00:00Z'], 'Europe/London')).toBeNull();
  });
});
