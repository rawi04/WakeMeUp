import type { ISODate, WallTime } from './time';

export type EventStatus = 'confirmed' | 'tentative' | 'cancelled';
export type Importance = 'high' | 'normal' | 'low';
export type CommuteMode = 'walking' | 'cycling' | 'transit' | 'driving';
export type AttendanceMode = 'online' | 'in_person';

/** Provider-neutral calendar event, as produced by any calendar adapter. */
export interface CalendarEvent {
  id: string;
  calendarId: string;
  title: string;
  /** ISO-8601 instant with offset or `Z`. */
  start: string;
  end: string;
  allDay?: boolean;
  location?: string | null;
  /** Video-call link if the provider exposes one. */
  conferenceUrl?: string | null;
  /** `null`/`undefined` = unknown; the engine will try to detect it. */
  isOnline?: boolean | null;
  status: EventStatus;
  /** User-assigned category used to match a morning routine (e.g. "university"). */
  category?: string | null;
  importance?: Importance;
  /** Explicit user choice. `false` = never affects wake-up time. */
  wakeRelevant?: boolean;
}

export interface RoutineStep {
  id: string;
  name: string;
  minutes: number;
}

export interface Routine {
  id: string;
  name: string;
  steps: RoutineStep[];
  /** Event categories this routine applies to. Highest priority match. */
  categories?: string[];
  /** Weekdays (0=Sun…6=Sat) this routine applies to. Second priority. */
  weekdays?: number[];
  /** Fallback routine when nothing else matches. */
  isDefault?: boolean;
}

export interface WakePreferences {
  timeZone: string;
  /** Used when no routine matches. */
  defaultPrepMinutes: number;
  /** Used for in-person events without a travel estimate. */
  defaultCommuteMinutes: number;
  commuteMode: CommuteMode;
  /** Arrive this many minutes before an event starts. */
  safetyBufferMinutes: number;
  /** Preparation before an online event (no routine match). */
  onlinePrepMinutes: number;
  targetSleepMinutes: number;
  /** Time typically needed to fall asleep. */
  sleepOnsetMinutes: number;
  /**
   * Latest preferred wake-up time. Rise never recommends waking *later* than
   * this; it wakes earlier only when a commitment requires it.
   */
  weekdayPreferredWake: WallTime;
  weekendPreferredWake: WallTime;
  /**
   * Local time before which events are treated as belonging to the previous
   * night (e.g. a 01:00 party), not as a morning commitment. Default "04:00".
   */
  dayBoundary?: WallTime;
}

export interface TravelEstimate {
  eventId: string;
  minutes: number;
  source: 'provider' | 'manual';
}

export interface WakeOverride {
  date: ISODate;
  wakeTime: WallTime;
  reason?: string;
}

export interface PlanInput {
  /** Local date the plan is for, in `preferences.timeZone`. */
  date: ISODate;
  events: CalendarEvent[];
  preferences: WakePreferences;
  routines: Routine[];
  travel?: TravelEstimate[];
  override?: WakeOverride | null;
  /** Current time, injected for determinism. */
  now: Date;
}

export type TravelSource = 'provider' | 'manual' | 'default' | 'none';
export type PrepSource = 'routine' | 'default' | 'online-default';

export interface PlannedCommitment {
  eventId: string;
  title: string;
  start: string;
  end: string;
  mode: AttendanceMode;
  location: string | null;
  travelMinutes: number;
  travelSource: TravelSource;
  prepMinutes: number;
  prepSource: PrepSource;
  routineId: string | null;
  routineName: string | null;
  arriveBy: string;
  departAt: string | null;
  /** Latest wake-up time that still makes this commitment. */
  latestWakeAt: string;
  tentative: boolean;
}

export interface ExcludedEvent {
  eventId: string;
  title: string;
  reason:
    | 'cancelled'
    | 'all_day'
    | 'not_wake_relevant'
    | 'low_importance'
    | 'started_previous_day'
    | 'night_event'
    | 'invalid_time';
}

export type ExplanationKind = 'commitment' | 'buffer' | 'travel' | 'prep' | 'wake' | 'preferred' | 'override' | 'bedtime';

export interface ExplanationStep {
  kind: ExplanationKind;
  label: string;
  /** Duration subtracted at this step, when applicable. */
  minutes?: number;
  /** Instant reached after this step. */
  at: string;
  /** Where the number came from — shown to the user so nothing looks invented. */
  source?: TravelSource | PrepSource | 'preference' | 'event' | 'user';
}

export type PlanWarningCode =
  | 'default_commute_used'
  | 'location_missing'
  | 'tentative_event'
  | 'wake_in_past'
  | 'short_sleep'
  | 'overlap'
  | 'override_later_than_needed';

export interface PlanWarning {
  code: PlanWarningCode;
  message: string;
  eventIds?: string[];
}

export type PlanBasis = 'commitment' | 'preferred' | 'override';

export interface WakePlan {
  date: ISODate;
  timeZone: string;
  basis: PlanBasis;
  /** Effective wake-up instant (override applied). */
  wakeAt: string;
  /** What Rise recommends, ignoring any override. */
  recommendedWakeAt: string;
  bedtimeAt: string;
  /** Sleep you get if you go to bed at `bedtimeAt` (target, minus nothing). */
  plannedSleepMinutes: number;
  firstCommitment: PlannedCommitment | null;
  /** The commitment that forces the earliest wake-up (may differ from first). */
  decidingCommitment: PlannedCommitment | null;
  commitments: PlannedCommitment[];
  excluded: ExcludedEvent[];
  explanation: ExplanationStep[];
  warnings: PlanWarning[];
  /** Stable hash of the decision; changes iff the wake-up decision changes. */
  fingerprint: string;
}
