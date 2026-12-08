import { describe, expect, it } from 'vitest';
import { computeWakePlan, attendanceMode, type CalendarEvent, type Routine, type WakePreferences, type PlanInput, localTime } from '../src';

const TZ = 'Europe/London';
// 2026-01-14 is a Wednesday in GMT (UTC+0), so `Z` times read as local times.
const DATE = '2026-01-14';
const NOW = new Date('2026-01-13T20:00:00Z');

const prefs: WakePreferences = {
  timeZone: TZ,
  defaultPrepMinutes: 40,
  defaultCommuteMinutes: 25,
  commuteMode: 'transit',
  safetyBufferMinutes: 15,
  onlinePrepMinutes: 20,
  targetSleepMinutes: 480,
  sleepOnsetMinutes: 0,
  weekdayPreferredWake: '10:00',
  weekendPreferredWake: '10:30',
};

const university: Routine = {
  id: 'r-uni',
  name: 'University',
  categories: ['university'],
  steps: [
    { id: 's1', name: 'Shower', minutes: 15 },
    { id: 's2', name: 'Breakfast', minutes: 15 },
    { id: 's3', name: 'Get dressed', minutes: 10 },
    { id: 's4', name: 'Pack bag', minutes: 5 },
  ],
};
const quick: Routine = { id: 'r-quick', name: 'Quick morning', isDefault: true, steps: [{ id: 'q1', name: 'Dress', minutes: 20 }] };

let n = 0;
function ev(start: string, end: string, extra: Partial<CalendarEvent> = {}): CalendarEvent {
  n += 1;
  return { id: extra.id ?? `e${n}`, calendarId: 'c1', title: extra.title ?? `Event ${n}`, start, end, status: 'confirmed', ...extra };
}

function plan(partial: Partial<PlanInput>) {
  return computeWakePlan({ date: DATE, events: [], preferences: prefs, routines: [], now: NOW, ...partial });
}
const t = (iso: string, tz = TZ) => localTime(new Date(iso), tz);

describe('computeWakePlan', () => {
  it('reproduces the specification example: 09:00 − 30 travel − 45 prep − 15 buffer = 07:30', () => {
    const lecture = ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { id: 'lec', category: 'university', location: 'Main Hall' });
    const p = plan({ events: [lecture], routines: [university], travel: [{ eventId: 'lec', minutes: 30, source: 'provider' }] });
    expect(t(p.wakeAt)).toBe('07:30');
    expect(p.basis).toBe('commitment');
    expect(t(p.decidingCommitment!.departAt!)).toBe('08:15');
    expect(t(p.bedtimeAt)).toBe('23:30');
    expect(p.explanation.map((s) => s.kind)).toEqual(['commitment', 'buffer', 'travel', 'prep', 'wake', 'bedtime']);
    expect(p.explanation.find((s) => s.kind === 'prep')?.source).toBe('routine');
  });

  it('1. one physical event without a route estimate uses the default commute and warns', () => {
    const p = plan({ events: [ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { location: '1 High St' })] });
    // 09:00 − 15 − 25 − 40 = 07:40
    expect(t(p.wakeAt)).toBe('07:40');
    expect(p.decidingCommitment?.travelSource).toBe('default');
    expect(p.warnings.map((w) => w.code)).toContain('default_commute_used');
  });

  it('2. one online event needs no commute and uses online prep time', () => {
    const p = plan({ events: [ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { location: 'https://meet.google.com/abc-defg-hij' })] });
    // 09:00 − 15 − 0 − 20 = 08:25
    expect(t(p.wakeAt)).toBe('08:25');
    expect(p.decidingCommitment?.mode).toBe('online');
    expect(p.decidingCommitment?.departAt).toBeNull();
    expect(p.explanation.some((s) => s.kind === 'travel')).toBe(false);
  });

  it('3. multiple events: a later in-person event can decide over an earlier online one', () => {
    const online = ev('2026-01-14T09:00:00Z', '2026-01-14T09:30:00Z', { id: 'call', isOnline: true });
    const far = ev('2026-01-14T09:30:00Z', '2026-01-14T11:00:00Z', { id: 'far', location: 'Campus' });
    const p = plan({ events: [far, online], travel: [{ eventId: 'far', minutes: 60, source: 'provider' }] });
    expect(p.firstCommitment?.eventId).toBe('call');
    expect(p.decidingCommitment?.eventId).toBe('far');
    // 09:30 − 15 − 60 − 40 = 07:35 (online call alone would allow 08:25)
    expect(t(p.wakeAt)).toBe('07:35');
    expect(p.commitments).toHaveLength(2);
  });

  it('4. a cancelled event is ignored and reported', () => {
    const p = plan({ events: [ev('2026-01-14T07:00:00Z', '2026-01-14T08:00:00Z', { status: 'cancelled', id: 'x' })] });
    expect(p.basis).toBe('preferred');
    expect(t(p.wakeAt)).toBe('10:00');
    expect(p.excluded).toEqual([expect.objectContaining({ eventId: 'x', reason: 'cancelled' })]);
  });

  it('5. a rescheduled event changes the wake time and the fingerprint', () => {
    const before = plan({ events: [ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { id: 'm', isOnline: true })] });
    const after = plan({ events: [ev('2026-01-14T10:00:00Z', '2026-01-14T11:00:00Z', { id: 'm', isOnline: true })] });
    expect(t(before.wakeAt)).toBe('08:25');
    expect(t(after.wakeAt)).toBe('09:25');
    expect(after.fingerprint).not.toBe(before.fingerprint);
    // Same input → same fingerprint (determinism).
    const again = plan({ events: [ev('2026-01-14T10:00:00Z', '2026-01-14T11:00:00Z', { id: 'm', isOnline: true })] });
    expect(again.fingerprint).toBe(after.fingerprint);
  });

  it('6. a missing location assumes in-person with the default commute and says so', () => {
    const p = plan({ events: [ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { location: null })] });
    expect(p.decidingCommitment?.mode).toBe('in_person');
    expect(p.warnings.map((w) => w.code)).toContain('location_missing');
  });

  it('7. routines: category match beats weekday and default; online uses routine only by category', () => {
    const weekdayRoutine: Routine = { id: 'r-wd', name: 'Weekday', weekdays: [3], steps: [{ id: 'w', name: 'All', minutes: 60 }] };
    const lecture = ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { category: 'University', location: 'Hall' });
    const p1 = plan({ events: [lecture], routines: [quick, weekdayRoutine, university] });
    expect(p1.decidingCommitment?.routineId).toBe('r-uni');
    expect(p1.decidingCommitment?.prepMinutes).toBe(45);

    const meeting = ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { location: 'Office' });
    expect(plan({ events: [meeting], routines: [quick, weekdayRoutine] }).decidingCommitment?.routineId).toBe('r-wd');

    const call = ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { isOnline: true });
    const p3 = plan({ events: [call], routines: [quick, weekdayRoutine] });
    expect(p3.decidingCommitment?.routineId).toBeNull();
    expect(p3.decidingCommitment?.prepSource).toBe('online-default');
  });

  it('8. manual commute override beats a provider estimate', () => {
    const e = ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { id: 'gym', location: 'Gym' });
    const p = plan({
      events: [e],
      travel: [
        { eventId: 'gym', minutes: 10, source: 'provider' },
        { eventId: 'gym', minutes: 35, source: 'manual' },
      ],
    });
    expect(p.decidingCommitment?.travelMinutes).toBe(35);
    expect(p.decidingCommitment?.travelSource).toBe('manual');
  });

  it('9. time zones: same instant, different user time zone → different local day handling', () => {
    // 14:00Z is 09:00 in New York (EST, UTC−5) on the 14th.
    const e = ev('2026-01-14T14:00:00Z', '2026-01-14T15:00:00Z', { isOnline: true });
    const ny = computeWakePlan({ date: DATE, events: [e], preferences: { ...prefs, timeZone: 'America/New_York' }, routines: [], now: NOW });
    expect(t(ny.wakeAt, 'America/New_York')).toBe('08:25');
    // In Tokyo the same event is at 23:00 on the 14th: after the preferred wake-up, so preferred wins.
    const tokyo = computeWakePlan({ date: DATE, events: [e], preferences: { ...prefs, timeZone: 'Asia/Tokyo' }, routines: [], now: NOW });
    expect(tokyo.basis).toBe('preferred');
    expect(t(tokyo.wakeAt, 'Asia/Tokyo')).toBe('10:00');
  });

  it('10. daylight saving: wake-up the morning clocks go forward is still exactly 80 minutes before arrival', () => {
    // UK clocks go forward at 01:00 GMT on 2026-03-29 (Sunday). 09:00 BST = 08:00Z.
    const e = ev('2026-03-29T08:00:00Z', '2026-03-29T09:00:00Z', { location: 'Park' });
    const p = computeWakePlan({ date: '2026-03-29', events: [e], preferences: prefs, routines: [], now: new Date('2026-03-28T12:00:00Z') });
    expect(t(p.wakeAt)).toBe('07:40'); // 09:00 − 15 − 25 − 40
    // Bedtime crosses the transition: 8h of real sleep, so the wall-clock bedtime is 22:40, not 23:40.
    expect(t(p.bedtimeAt)).toBe('22:40');
    expect(new Date(p.wakeAt).getTime() - new Date(p.bedtimeAt).getTime()).toBe(480 * 60_000);
  });

  it('11. overnight events: started yesterday or during the night do not set the wake-up', () => {
    const nightShift = ev('2026-01-13T22:00:00Z', '2026-01-14T06:00:00Z', { id: 'shift' });
    const party = ev('2026-01-14T01:00:00Z', '2026-01-14T03:00:00Z', { id: 'party' });
    const p = plan({ events: [nightShift, party] });
    expect(p.basis).toBe('preferred');
    expect(p.excluded.map((x) => [x.eventId, x.reason])).toEqual([
      ['shift', 'started_previous_day'],
      ['party', 'night_event'],
    ]);
  });

  it('12. overlapping commitments are flagged', () => {
    const a = ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { id: 'a', isOnline: true });
    const b = ev('2026-01-14T09:30:00Z', '2026-01-14T10:30:00Z', { id: 'b', isOnline: true });
    const p = plan({ events: [a, b] });
    expect(p.warnings.find((w) => w.code === 'overlap')?.eventIds).toEqual(['a', 'b']);
  });

  it('13. no commitments → preferred wake-up time; weekend preference on weekends', () => {
    expect(t(plan({}).wakeAt)).toBe('10:00');
    const sat = computeWakePlan({ date: '2026-01-17', events: [], preferences: prefs, routines: [], now: NOW });
    expect(t(sat.wakeAt)).toBe('10:30');
    expect(sat.decidingCommitment).toBeNull();
  });

  it('never recommends waking later than the preferred time when a commitment allows sleeping in', () => {
    const late = ev('2026-01-14T14:00:00Z', '2026-01-14T15:00:00Z', { isOnline: true });
    const p = plan({ events: [late] });
    expect(p.basis).toBe('preferred');
    expect(t(p.wakeAt)).toBe('10:00');
    expect(p.explanation[0]?.label).toMatch(/preferred wake-up time is 10:00/);
  });

  it('excludes all-day, low-importance and not-wake-relevant events', () => {
    const p = plan({
      events: [
        ev('2026-01-14T00:00:00Z', '2026-01-15T00:00:00Z', { id: 'ad', allDay: true }),
        ev('2026-01-14T06:00:00Z', '2026-01-14T07:00:00Z', { id: 'lo', importance: 'low' }),
        ev('2026-01-14T06:00:00Z', '2026-01-14T07:00:00Z', { id: 'nw', wakeRelevant: false }),
      ],
    });
    expect(p.basis).toBe('preferred');
    expect(p.excluded.map((x) => x.reason).sort()).toEqual(['all_day', 'low_importance', 'not_wake_relevant']);
  });

  it('applies a manual override, keeps the recommendation, and warns if it is too late', () => {
    const e = ev('2026-01-14T09:00:00Z', '2026-01-14T10:00:00Z', { isOnline: true });
    const p = plan({ events: [e], override: { date: DATE, wakeTime: '08:45', reason: 'Late night' } });
    expect(p.basis).toBe('override');
    expect(t(p.wakeAt)).toBe('08:45');
    expect(t(p.recommendedWakeAt)).toBe('08:25');
    expect(p.warnings.map((w) => w.code)).toContain('override_later_than_needed');
    // An override for a different date is ignored.
    expect(plan({ events: [e], override: { date: '2026-01-15', wakeTime: '05:00' } }).basis).toBe('commitment');
  });

  it('warns about short sleep and past wake-ups relative to `now`', () => {
    const e = ev('2026-01-14T07:00:00Z', '2026-01-14T08:00:00Z', { isOnline: true });
    const lateNight = plan({ events: [e], now: new Date('2026-01-14T02:00:00Z') });
    expect(lateNight.warnings.find((w) => w.code === 'short_sleep')?.message).toMatch(/4 h 25 min/);
    const morning = plan({ events: [e], now: new Date('2026-01-14T07:00:00Z') });
    expect(morning.warnings.map((w) => w.code)).toContain('wake_in_past');
  });

  it('rejects invalid input instead of guessing', () => {
    expect(() => plan({ date: '2026-02-30' })).toThrow(RangeError);
    expect(() => computeWakePlan({ date: DATE, events: [], preferences: { ...prefs, timeZone: 'Mars/Base' }, routines: [], now: NOW })).toThrow(RangeError);
    expect(() => computeWakePlan({ date: DATE, events: [], preferences: { ...prefs, safetyBufferMinutes: -5 }, routines: [], now: NOW })).toThrow(RangeError);
    const p = plan({ events: [ev('nope', '2026-01-14T10:00:00Z', { id: 'bad' })] });
    expect(p.excluded[0]?.reason).toBe('invalid_time');
  });
});

describe('attendanceMode', () => {
  const base = { id: 'x', calendarId: 'c', title: 'x', start: '', end: '', status: 'confirmed' as const };
  it.each([
    [{ location: 'Zoom' }, 'online'],
    [{ location: 'https://teams.microsoft.com/l/meetup' }, 'online'],
    [{ conferenceUrl: 'https://meet.google.com/x' }, 'online'],
    [{ location: 'Room 4, Library', conferenceUrl: 'https://meet.google.com/x' }, 'in_person'],
    [{ location: 'Zoom', isOnline: false }, 'in_person'],
    [{}, 'in_person'],
  ])('%j → %s', (extra, mode) => {
    expect(attendanceMode({ ...base, ...extra })).toBe(mode);
  });
});
