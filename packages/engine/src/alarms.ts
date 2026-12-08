import { diffMinutes, type ISODate } from './time';
import type { WakePlan } from './types';

export type AlarmKind = 'auto' | 'manual';

/**
 * - scheduled: the platform accepted it and will fire it.
 * - active: currently ringing / awaiting dismissal.
 * - disabled: turned off by the user.
 * - requires_permission: the OS permission is missing.
 * - requires_confirmation: Rise can't guarantee it will ring (e.g. only a
 *   notification could be scheduled); the user must confirm or set it manually.
 * - failed: the platform rejected it.
 */
export type AlarmStatus = 'scheduled' | 'active' | 'disabled' | 'requires_permission' | 'requires_confirmation' | 'failed';

export interface AlarmRecord {
  id: string;
  date: ISODate;
  kind: AlarmKind;
  /** ISO instant. */
  time: string;
  enabled: boolean;
  status: AlarmStatus;
  platformId: string | null;
  planFingerprint: string | null;
  label?: string;
}

export type AlarmAction =
  | { type: 'create'; date: ISODate; time: string; fingerprint: string }
  | { type: 'update'; alarmId: string; from: string; to: string; fingerprint: string }
  | { type: 'retry'; alarmId: string; time: string; fingerprint: string }
  | { type: 'cancel'; alarmId: string; reason: 'duplicate' | 'auto_scheduling_off' };

export interface AlarmChange {
  date: ISODate;
  alarmId: string;
  from: string;
  to: string;
  /** Positive = later. */
  deltaMinutes: number;
  significant: boolean;
  /** The user had disabled this alarm; the time was updated but it stays off. */
  userDisabled: boolean;
}

export interface ReconcileOptions {
  autoSchedule: boolean;
  /** Changes at least this large are surfaced as a notification. */
  significantChangeMinutes?: number;
}

function rank(a: AlarmRecord): number {
  // Prefer keeping the alarm most likely to actually ring.
  if (a.enabled && a.status === 'scheduled') return 0;
  if (a.enabled) return 1;
  return 2;
}

/**
 * Computes the actions needed to make the platform's automatic alarm for
 * `plan.date` match the plan. Manual alarms are never touched.
 *
 * Invariants:
 * - At most one automatic alarm per date (extras are cancelled → no duplicates).
 * - A user-disabled alarm is never silently re-enabled.
 * - Every time change is reported in `change` so the UI can explain it.
 */
export function reconcileAutoAlarm(
  existing: readonly AlarmRecord[],
  plan: WakePlan,
  options: ReconcileOptions,
): { actions: AlarmAction[]; change: AlarmChange | null } {
  const threshold = options.significantChangeMinutes ?? 10;
  const autos = existing
    .filter((a) => a.kind === 'auto' && a.date === plan.date)
    .sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));

  const [primary, ...duplicates] = autos;
  const actions: AlarmAction[] = duplicates.map((d) => ({ type: 'cancel', alarmId: d.id, reason: 'duplicate' }));

  if (!options.autoSchedule) {
    if (primary) actions.push({ type: 'cancel', alarmId: primary.id, reason: 'auto_scheduling_off' });
    return { actions, change: null };
  }

  if (!primary) {
    actions.push({ type: 'create', date: plan.date, time: plan.wakeAt, fingerprint: plan.fingerprint });
    return { actions, change: null };
  }

  const delta = diffMinutes(new Date(plan.wakeAt), new Date(primary.time));
  if (delta === 0) {
    if (primary.enabled && (primary.status === 'failed' || primary.status === 'requires_permission')) {
      actions.push({ type: 'retry', alarmId: primary.id, time: plan.wakeAt, fingerprint: plan.fingerprint });
    }
    return { actions, change: null };
  }

  actions.push({ type: 'update', alarmId: primary.id, from: primary.time, to: plan.wakeAt, fingerprint: plan.fingerprint });
  return {
    actions,
    change: {
      date: plan.date,
      alarmId: primary.id,
      from: primary.time,
      to: plan.wakeAt,
      deltaMinutes: delta,
      significant: Math.abs(delta) >= threshold,
      userDisabled: !primary.enabled,
    },
  };
}

/** True if an enabled alarm already exists for the same minute. */
export function isDuplicateAlarm(existing: readonly AlarmRecord[], time: string, ignoreId?: string): boolean {
  const t = new Date(time).getTime();
  return existing.some((a) => a.id !== ignoreId && a.enabled && Math.abs(new Date(a.time).getTime() - t) < 60_000);
}
