/**
 * Time-zone aware helpers built only on `Intl` so the engine has no runtime
 * dependencies and behaves identically on device, in tests and on a server.
 *
 * Convention: every instant is a JS `Date` (absolute UTC time). Wall-clock
 * concepts ("2026-03-29", "07:30") are always interpreted in an explicit IANA
 * time zone. Subtracting minutes from an instant is DST-safe because it works
 * in absolute time: "45 minutes before 09:00" is always 45 real minutes.
 */

export const MINUTE_MS = 60_000;

/** Local calendar date, `YYYY-MM-DD`. */
export type ISODate = string;
/** Local wall-clock time, `HH:mm` (24h). */
export type WallTime = string;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isISODate(value: string): boolean {
  const m = DATE_RE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === value;
}

export function isWallTime(value: string): boolean {
  return TIME_RE.test(value);
}

export function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * MINUTE_MS);
}

export function diffMinutes(later: Date, earlier: Date): number {
  return Math.round((later.getTime() - earlier.getTime()) / MINUTE_MS);
}

export function minDate(a: Date, b: Date): Date {
  return a.getTime() <= b.getTime() ? a : b;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatterCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(timeZone, f);
  }
  return f;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    partsFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function zonedParts(instant: Date, timeZone: string): ZonedParts {
  const out: Record<string, number> = {};
  for (const p of partsFormatter(timeZone).formatToParts(instant)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return {
    year: out.year ?? 0,
    month: out.month ?? 0,
    day: out.day ?? 0,
    // Some engines render midnight as 24 even with h23.
    hour: (out.hour ?? 0) % 24,
    minute: out.minute ?? 0,
    second: out.second ?? 0,
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

export function localDate(instant: Date, timeZone: string): ISODate {
  const p = zonedParts(instant, timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function localTime(instant: Date, timeZone: string): WallTime {
  const p = zonedParts(instant, timeZone);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Minutes since local midnight for an instant. */
export function localMinuteOfDay(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  return p.hour * 60 + p.minute;
}

/** UTC offset (minutes east of UTC) in effect at `instant`. */
function offsetMinutes(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const truncated = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((asUtc - truncated) / MINUTE_MS);
}

/**
 * Converts a local wall-clock time on a local date to an instant.
 *
 * DST handling (deterministic):
 * - Gap (spring forward, e.g. 02:30 does not exist): resolves to the instant
 *   using the offset *before* the transition, which lands after the gap.
 * - Overlap (fall back, e.g. 01:30 happens twice): resolves to the earlier
 *   occurrence — for an alarm, earlier is the safe choice.
 */
export function zonedTimeToInstant(date: ISODate, time: WallTime, timeZone: string): Date {
  const dm = DATE_RE.exec(date);
  const tm = TIME_RE.exec(time);
  if (!dm || !tm) throw new RangeError(`Invalid local date/time: ${date} ${time}`);
  const wallAsUtc = Date.UTC(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), Number(tm[1]), Number(tm[2]));

  // Candidate offsets: those in effect a few hours either side of the wall time.
  const before = offsetMinutes(new Date(wallAsUtc - 12 * 60 * MINUTE_MS), timeZone);
  const after = offsetMinutes(new Date(wallAsUtc + 12 * 60 * MINUTE_MS), timeZone);
  const candidates = [...new Set([before, after])]
    .map((off) => new Date(wallAsUtc - off * MINUTE_MS))
    .filter((inst) => localTime(inst, timeZone) === time && localDate(inst, timeZone) === date)
    .sort((a, b) => a.getTime() - b.getTime());

  const first = candidates[0];
  if (first) return first; // normal or overlap → earliest valid instant
  // Gap: wall time doesn't exist; apply the pre-transition offset.
  return new Date(wallAsUtc - before * MINUTE_MS);
}

export function addDays(date: ISODate, days: number): ISODate {
  const m = DATE_RE.exec(date);
  if (!m) throw new RangeError(`Invalid date: ${date}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(date: ISODate): number {
  const m = DATE_RE.exec(date);
  if (!m) throw new RangeError(`Invalid date: ${date}`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
}

export function isWeekend(date: ISODate): boolean {
  const d = weekday(date);
  return d === 0 || d === 6;
}

export function parseInstant(value: string): Date {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new RangeError(`Invalid instant: ${value}`);
  return d;
}

export function formatDuration(minutes: number): string {
  const sign = minutes < 0 ? '-' : '';
  const abs = Math.abs(Math.round(minutes));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h === 0) return `${sign}${m} min`;
  if (m === 0) return `${sign}${h} h`;
  return `${sign}${h} h ${m} min`;
}
