import { describe, expect, it } from 'vitest';
import { addDays, formatDuration, isISODate, localDate, localTime, weekday, zonedTimeToInstant, moveStep, selectRoutine } from '../src';

describe('zonedTimeToInstant', () => {
  it('converts ordinary local times', () => {
    expect(zonedTimeToInstant('2026-01-14', '07:30', 'Europe/London').toISOString()).toBe('2026-01-14T07:30:00.000Z');
    expect(zonedTimeToInstant('2026-07-14', '07:30', 'Europe/London').toISOString()).toBe('2026-07-14T06:30:00.000Z');
    expect(zonedTimeToInstant('2026-01-14', '07:30', 'America/New_York').toISOString()).toBe('2026-01-14T12:30:00.000Z');
    expect(zonedTimeToInstant('2026-01-14', '07:30', 'Asia/Kolkata').toISOString()).toBe('2026-01-14T02:00:00.000Z');
  });

  it('resolves a non-existent time in the spring-forward gap to after the gap', () => {
    // US clocks jump 02:00 → 03:00 on 2026-03-08.
    const inst = zonedTimeToInstant('2026-03-08', '02:30', 'America/New_York');
    expect(localTime(inst, 'America/New_York')).toBe('03:30');
  });

  it('resolves an ambiguous fall-back time to the earlier occurrence', () => {
    // US clocks go 02:00 → 01:00 on 2026-11-01; 01:30 happens twice. Earlier = EDT (UTC−4).
    expect(zonedTimeToInstant('2026-11-01', '01:30', 'America/New_York').toISOString()).toBe('2026-11-01T05:30:00.000Z');
  });

  it('rejects malformed input', () => {
    expect(() => zonedTimeToInstant('2026-1-4', '07:30', 'UTC')).toThrow(RangeError);
    expect(() => zonedTimeToInstant('2026-01-04', '24:00', 'UTC')).toThrow(RangeError);
  });
});

describe('date helpers', () => {
  it('localDate/localTime honour the time zone', () => {
    const d = new Date('2026-01-14T23:30:00Z');
    expect(localDate(d, 'Europe/London')).toBe('2026-01-14');
    expect(localDate(d, 'Asia/Tokyo')).toBe('2026-01-15');
    expect(localTime(d, 'Asia/Tokyo')).toBe('08:30');
  });
  it('addDays crosses months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('weekday and validation', () => {
    expect(weekday('2026-01-14')).toBe(3);
    expect(isISODate('2026-02-29')).toBe(false);
    expect(isISODate('2028-02-29')).toBe(true);
  });
  it('formatDuration', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(60)).toBe('1 h');
    expect(formatDuration(95)).toBe('1 h 35 min');
  });
});

describe('routines', () => {
  const r = { id: 'r', name: 'R', steps: [{ id: 'a', name: 'A', minutes: 1 }, { id: 'b', name: 'B', minutes: 2 }, { id: 'c', name: 'C', minutes: 3 }] };
  it('moveStep reorders immutably and ignores out-of-range moves', () => {
    expect(moveStep(r, 0, 2).steps.map((s) => s.id)).toEqual(['b', 'c', 'a']);
    expect(r.steps.map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(moveStep(r, 0, 9)).toBe(r);
  });
  it('selectRoutine returns null when nothing matches', () => {
    expect(selectRoutine([r], { date: '2026-01-14' })).toBeNull();
  });
});
