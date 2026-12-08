import {
  addDays,
  addMinutes,
  diffMinutes,
  formatDuration,
  isISODate,
  isValidTimeZone,
  isWeekend,
  localTime,
  zonedTimeToInstant,
} from './time';
import { routineMinutes, selectRoutine } from './routines';
import type {
  AttendanceMode,
  CalendarEvent,
  ExcludedEvent,
  ExplanationStep,
  PlanInput,
  PlanWarning,
  PlannedCommitment,
  PrepSource,
  TravelEstimate,
  TravelSource,
  WakePlan,
  WakePreferences,
} from './types';

const ONLINE_LOCATION = /(https?:\/\/|zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com)/i;
const ONLINE_WORDS = /^\s*(online|virtual|remote|zoom|teams|microsoft teams|google meet|meet|video call|webex)\s*$/i;

/**
 * Decides whether an event is attended online.
 * Hybrid events (physical location *and* a video link) are treated as in
 * person: assuming travel is needed is the safe failure mode.
 */
export function attendanceMode(event: CalendarEvent): AttendanceMode {
  if (event.isOnline === true) return 'online';
  if (event.isOnline === false) return 'in_person';
  const location = event.location?.trim() ?? '';
  if (location && (ONLINE_LOCATION.test(location) || ONLINE_WORDS.test(location))) return 'online';
  if (!location && event.conferenceUrl) return 'online';
  return 'in_person';
}

function travelFor(eventId: string, travel: readonly TravelEstimate[]): TravelEstimate | undefined {
  // A manual override always beats a provider estimate.
  const matches = travel.filter((t) => t.eventId === eventId && Number.isFinite(t.minutes) && t.minutes >= 0);
  return matches.find((t) => t.source === 'manual') ?? matches.find((t) => t.source === 'provider');
}

/** FNV-1a 32-bit — tiny, deterministic, good enough for change detection. */
export function fingerprint(value: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function validatePreferences(p: WakePreferences): void {
  if (!isValidTimeZone(p.timeZone)) throw new RangeError(`Unknown time zone: ${p.timeZone}`);
  const durations: Array<[string, number]> = [
    ['defaultPrepMinutes', p.defaultPrepMinutes],
    ['defaultCommuteMinutes', p.defaultCommuteMinutes],
    ['safetyBufferMinutes', p.safetyBufferMinutes],
    ['onlinePrepMinutes', p.onlinePrepMinutes],
    ['targetSleepMinutes', p.targetSleepMinutes],
    ['sleepOnsetMinutes', p.sleepOnsetMinutes],
  ];
  for (const [name, v] of durations) {
    if (!Number.isFinite(v) || v < 0 || v > 24 * 60) throw new RangeError(`${name} must be between 0 and 1440 minutes`);
  }
}

/**
 * Core of Rise. Given a day's events and the user's preferences, returns the
 * recommended wake-up plan plus a step-by-step explanation.
 *
 *   wake = commitment start − safety buffer − travel − preparation
 *
 * computed for every relevant commitment of the day; the earliest result wins
 * (a later in-person event with a long commute can matter more than an
 * earlier online one). The result is capped by the user's preferred wake-up
 * time, so Rise only wakes the user earlier when something requires it.
 *
 * Pure and deterministic: same input → same output, `now` is injected.
 */
export function computeWakePlan(input: PlanInput): WakePlan {
  const { date, preferences: prefs, routines, now } = input;
  if (!isISODate(date)) throw new RangeError(`Invalid date: ${date}`);
  validatePreferences(prefs);
  const tz = prefs.timeZone;
  const travel = input.travel ?? [];

  const midnight = zonedTimeToInstant(date, '00:00', tz);
  const boundary = prefs.dayBoundary ?? '04:00';
  const dayStart = zonedTimeToInstant(date, boundary, tz);
  const dayEnd = zonedTimeToInstant(addDays(date, 1), boundary, tz);

  const excluded: ExcludedEvent[] = [];
  const commitments: PlannedCommitment[] = [];
  const warnings: PlanWarning[] = [];

  for (const event of input.events) {
    const start = new Date(event.start);
    const end = new Date(event.end);
    const exclude = (reason: ExcludedEvent['reason']) => excluded.push({ eventId: event.id, title: event.title, reason });

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      exclude('invalid_time');
      continue;
    }
    const startsToday = start >= midnight && start < dayEnd;
    const spansIntoToday = start < midnight && end > midnight;
    if (!startsToday && !spansIntoToday) continue; // belongs to another day

    if (event.status === 'cancelled') exclude('cancelled');
    else if (event.allDay) exclude('all_day');
    else if (event.wakeRelevant === false) exclude('not_wake_relevant');
    else if (event.importance === 'low') exclude('low_importance');
    else if (spansIntoToday) exclude('started_previous_day');
    else if (start < dayStart) exclude('night_event');
    else commitments.push(planCommitment(event, start, date, prefs, routines, travel, warnings));
  }

  commitments.sort((a, b) => a.start.localeCompare(b.start) || a.eventId.localeCompare(b.eventId));

  const first = commitments[0] ?? null;
  const deciding =
    commitments.reduce<PlannedCommitment | null>((best, c) => {
      if (!best) return c;
      const diff = new Date(c.latestWakeAt).getTime() - new Date(best.latestWakeAt).getTime();
      return diff < 0 || (diff === 0 && c.start < best.start) ? c : best;
    }, null) ?? null;

  const preferredTime = isWeekend(date) ? prefs.weekendPreferredWake : prefs.weekdayPreferredWake;
  const preferredAt = zonedTimeToInstant(date, preferredTime, tz);

  let recommended = preferredAt;
  let basis: WakePlan['basis'] = 'preferred';
  if (deciding && new Date(deciding.latestWakeAt) <= preferredAt) {
    recommended = new Date(deciding.latestWakeAt);
    basis = 'commitment';
  }

  const explanation: ExplanationStep[] = [];
  if (deciding && basis === 'commitment') {
    explanation.push(...explainCommitment(deciding, tz));
  } else {
    explanation.push({
      kind: 'preferred',
      label: deciding
        ? `Your first commitment would let you sleep until ${localTime(new Date(deciding.latestWakeAt), tz)}, but your preferred wake-up time is ${preferredTime}`
        : `Nothing on your calendar needs an earlier start — using your preferred wake-up time`,
      at: preferredAt.toISOString(),
      source: 'preference',
    });
  }

  let wakeAt = recommended;
  const override = input.override && input.override.date === date ? input.override : null;
  if (override) {
    wakeAt = zonedTimeToInstant(date, override.wakeTime, tz);
    basis = 'override';
    explanation.push({
      kind: 'override',
      label: override.reason ? `You set ${override.wakeTime} manually: ${override.reason}` : `You set ${override.wakeTime} manually`,
      at: wakeAt.toISOString(),
      source: 'user',
    });
    if (deciding && wakeAt > new Date(deciding.latestWakeAt)) {
      const late = diffMinutes(wakeAt, new Date(deciding.latestWakeAt));
      warnings.push({
        code: 'override_later_than_needed',
        message: `Your manual alarm is ${formatDuration(late)} later than needed for “${deciding.title}”.`,
        eventIds: [deciding.eventId],
      });
    }
  }

  const bedtime = addMinutes(wakeAt, -(prefs.targetSleepMinutes + prefs.sleepOnsetMinutes));
  explanation.push({
    kind: 'bedtime',
    label: `Go to bed for ${formatDuration(prefs.targetSleepMinutes)} of sleep${prefs.sleepOnsetMinutes ? ` (+${prefs.sleepOnsetMinutes} min to fall asleep)` : ''}`,
    minutes: prefs.targetSleepMinutes + prefs.sleepOnsetMinutes,
    at: bedtime.toISOString(),
    source: 'preference',
  });

  if (wakeAt <= now) {
    warnings.push({ code: 'wake_in_past', message: 'This wake-up time has already passed.' });
  } else if (now > bedtime) {
    const achievable = Math.max(0, diffMinutes(wakeAt, now) - prefs.sleepOnsetMinutes);
    warnings.push({
      code: 'short_sleep',
      message: `If you go to bed now you'll get about ${formatDuration(achievable)} of sleep (goal ${formatDuration(prefs.targetSleepMinutes)}).`,
    });
  }
  if (deciding?.tentative) {
    warnings.push({
      code: 'tentative_event',
      message: `“${deciding.title}” is tentative — confirm it so your alarm isn't earlier than needed.`,
      eventIds: [deciding.eventId],
    });
  }
  for (let i = 0; i < commitments.length; i++) {
    for (let j = i + 1; j < commitments.length; j++) {
      const a = commitments[i]!;
      const b = commitments[j]!;
      if (b.start < a.end) {
        warnings.push({ code: 'overlap', message: `“${a.title}” overlaps with “${b.title}”.`, eventIds: [a.eventId, b.eventId] });
      }
    }
  }

  const wakeIso = wakeAt.toISOString();
  return {
    date,
    timeZone: tz,
    basis,
    wakeAt: wakeIso,
    recommendedWakeAt: recommended.toISOString(),
    bedtimeAt: bedtime.toISOString(),
    plannedSleepMinutes: prefs.targetSleepMinutes,
    firstCommitment: first,
    decidingCommitment: deciding,
    commitments,
    excluded,
    explanation,
    warnings,
    fingerprint: fingerprint(JSON.stringify([date, tz, wakeIso, recommended.toISOString(), deciding?.eventId ?? null, deciding?.start ?? null])),
  };
}

function planCommitment(
  event: CalendarEvent,
  start: Date,
  date: string,
  prefs: WakePreferences,
  routines: PlanInput['routines'],
  travel: readonly TravelEstimate[],
  warnings: PlanWarning[],
): PlannedCommitment {
  const mode = attendanceMode(event);
  const location = event.location?.trim() || null;

  let travelMinutes = 0;
  let travelSource: TravelSource = 'none';
  if (mode === 'in_person') {
    const estimate = travelFor(event.id, travel);
    if (estimate) {
      travelMinutes = Math.round(estimate.minutes);
      travelSource = estimate.source;
    } else {
      travelMinutes = prefs.defaultCommuteMinutes;
      travelSource = 'default';
      warnings.push(
        location
          ? { code: 'default_commute_used', message: `No route estimate for “${event.title}” — using your default commute (${formatDuration(travelMinutes)}).`, eventIds: [event.id] }
          : { code: 'location_missing', message: `“${event.title}” has no location — assuming your default commute (${formatDuration(travelMinutes)}).`, eventIds: [event.id] },
      );
    }
  }

  // Online events only use a routine explicitly assigned to their category —
  // a "University" routine with "pack bag, leave home" doesn't fit a video call.
  const match = selectRoutine(routines, { category: event.category, date });
  let prepMinutes: number;
  let prepSource: PrepSource;
  let routine = match?.routine ?? null;
  if (match && (mode === 'in_person' || match.match === 'category')) {
    prepMinutes = routineMinutes(match.routine);
    prepSource = 'routine';
  } else {
    routine = null;
    prepMinutes = mode === 'online' ? prefs.onlinePrepMinutes : prefs.defaultPrepMinutes;
    prepSource = mode === 'online' ? 'online-default' : 'default';
  }

  const arriveBy = addMinutes(start, -prefs.safetyBufferMinutes);
  const departAt = mode === 'in_person' ? addMinutes(arriveBy, -travelMinutes) : null;
  const latestWake = addMinutes(departAt ?? arriveBy, -prepMinutes);

  return {
    eventId: event.id,
    title: event.title,
    start: start.toISOString(),
    end: new Date(event.end).toISOString(),
    mode,
    location,
    travelMinutes,
    travelSource,
    prepMinutes,
    prepSource,
    routineId: routine?.id ?? null,
    routineName: routine?.name ?? null,
    arriveBy: arriveBy.toISOString(),
    departAt: departAt?.toISOString() ?? null,
    latestWakeAt: latestWake.toISOString(),
    tentative: event.status === 'tentative',
  };
}

const TRAVEL_LABEL: Record<TravelSource, string> = {
  provider: 'Travel (route estimate)',
  manual: 'Travel (your estimate)',
  default: 'Travel (your default commute)',
  none: 'Travel',
};

function explainCommitment(c: PlannedCommitment, tz: string): ExplanationStep[] {
  const steps: ExplanationStep[] = [
    { kind: 'commitment', label: `${c.title} starts${c.mode === 'online' ? ' (online)' : ''}`, at: c.start, source: 'event' },
  ];
  const buffer = diffMinutes(new Date(c.start), new Date(c.arriveBy));
  if (buffer > 0) {
    steps.push({ kind: 'buffer', label: c.mode === 'online' ? 'Be ready early' : 'Arrive early', minutes: buffer, at: c.arriveBy, source: 'preference' });
  }
  if (c.mode === 'in_person' && c.departAt) {
    steps.push({ kind: 'travel', label: `${TRAVEL_LABEL[c.travelSource]} — leave at ${localTime(new Date(c.departAt), tz)}`, minutes: c.travelMinutes, at: c.departAt, source: c.travelSource });
  }
  steps.push({
    kind: 'prep',
    label: c.routineName ? `Morning routine: ${c.routineName}` : c.prepSource === 'online-default' ? 'Get ready for an online event' : 'Get ready (your default preparation time)',
    minutes: c.prepMinutes,
    at: c.latestWakeAt,
    source: c.prepSource,
  });
  steps.push({ kind: 'wake', label: 'Recommended wake-up', at: c.latestWakeAt });
  return steps;
}
