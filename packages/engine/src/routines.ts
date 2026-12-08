import { weekday, type ISODate } from './time';
import type { Routine } from './types';

export function routineMinutes(routine: Routine): number {
  return routine.steps.reduce((sum, s) => sum + Math.max(0, Math.round(s.minutes)), 0);
}

export type RoutineMatch = 'category' | 'weekday' | 'default';

/**
 * Picks the morning routine for a commitment. Priority:
 *   1. a routine assigned to the event's category,
 *   2. a routine assigned to the weekday,
 *   3. the routine flagged as default.
 * Ties resolve to the first routine in the list (user-defined order).
 */
export function selectRoutine(
  routines: readonly Routine[],
  ctx: { category?: string | null; date: ISODate },
): { routine: Routine; match: RoutineMatch } | null {
  const category = ctx.category?.trim().toLowerCase();
  if (category) {
    const byCategory = routines.find((r) => r.categories?.some((c) => c.trim().toLowerCase() === category));
    if (byCategory) return { routine: byCategory, match: 'category' };
  }
  const day = weekday(ctx.date);
  const byDay = routines.find((r) => r.weekdays?.includes(day));
  if (byDay) return { routine: byDay, match: 'weekday' };
  const fallback = routines.find((r) => r.isDefault);
  return fallback ? { routine: fallback, match: 'default' } : null;
}

/** Moves a step within a routine; returns a new routine (immutable). */
export function moveStep(routine: Routine, from: number, to: number): Routine {
  if (from < 0 || from >= routine.steps.length || to < 0 || to >= routine.steps.length) return routine;
  const steps = [...routine.steps];
  const [moved] = steps.splice(from, 1);
  if (moved) steps.splice(to, 0, moved);
  return { ...routine, steps };
}
