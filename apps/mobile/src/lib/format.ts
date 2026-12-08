import { getCalendars } from 'expo-localization';
import { addDays, diffMinutes, formatDuration, localDate, type CommuteMode, type ISODate, type Routine } from '@rise/engine';

const uses24h = () => getCalendars()[0]?.uses24hourClock ?? true;
const cache = new Map<string, Intl.DateTimeFormat>();

function fmt(key: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  let f = cache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(undefined, opts);
    cache.set(key, f);
  }
  return f;
}

/** "07:30" or "7:30 AM", in the plan's time zone, following the device clock setting. */
export function formatTime(iso: string, timeZone: string): string {
  const h24 = uses24h();
  return fmt(`t|${timeZone}|${h24}`, { hour: h24 ? '2-digit' : 'numeric', minute: '2-digit', hourCycle: h24 ? 'h23' : 'h12', timeZone }).format(new Date(iso));
}

export function formatRange(startIso: string, endIso: string, timeZone: string): string {
  return `${formatTime(startIso, timeZone)}–${formatTime(endIso, timeZone)}`;
}

/** "Today", "Tomorrow" or "Wednesday 14 Jan". */
export function dayLabel(date: ISODate, timeZone: string, now = new Date()): string {
  const today = localDate(now, timeZone);
  if (date === today) return 'Today';
  if (date === addDays(today, 1)) return 'Tomorrow';
  if (date === addDays(today, -1)) return 'Yesterday';
  const [y, m, d] = date.split('-').map(Number);
  return fmt('day', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

export function shortDay(date: ISODate): string {
  const [y, m, d] = date.split('-').map(Number);
  return fmt('short', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}

/** "in 7 h 20 min". */
export function relative(iso: string, now = new Date()): string {
  const mins = diffMinutes(new Date(iso), now);
  if (mins <= 0) return mins > -1 ? 'now' : `${formatDuration(-mins)} ago`;
  return `in ${formatDuration(mins)}`;
}

export { formatDuration };

export const COMMUTE_OPTIONS: { value: CommuteMode; label: string }[] = [
  { value: 'walking', label: 'Walk' },
  { value: 'cycling', label: 'Cycle' },
  { value: 'transit', label: 'Transit' },
  { value: 'driving', label: 'Drive' },
];

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function assignmentSummary(r: Routine): string {
  const parts: string[] = [];
  if (r.categories?.length) parts.push(`Events tagged ${r.categories.join(', ')}`);
  if (r.weekdays?.length) parts.push(r.weekdays.map((d) => WEEKDAYS[d]).join(' '));
  if (r.isDefault) parts.push('Default');
  return parts.join(' · ') || 'Not assigned — used only when chosen for an event';
}
