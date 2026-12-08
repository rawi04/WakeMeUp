import { addMinutes, diffMinutes, formatDuration } from './time';

export type SnoozeRisk = 'none' | 'ok' | 'tight' | 'at_risk' | 'late';

export interface SnoozeInput {
  now: Date;
  snoozeMinutes: number;
  /** When the user must leave home (in-person), if any. */
  departAt: string | null;
  /** Commitment start; used as the deadline for online events. */
  commitmentStart: string | null;
  commitmentTitle?: string | null;
  /** Preparation time still needed after getting up. */
  prepMinutes: number;
}

export interface SnoozeAssessment {
  resumeAt: string;
  /** Minutes between the end of the snooze and the deadline. */
  minutesRemaining: number | null;
  /** Prep time that would be left over (negative = not enough). */
  slackMinutes: number | null;
  maxSafeSnoozeMinutes: number | null;
  risk: SnoozeRisk;
  message: string;
}

/** Minimum slack before a snooze is considered "tight". */
const TIGHT_SLACK = 10;

/**
 * Context-aware snooze: tells the user what a snooze costs them before they
 * take it. Never changes any alarm by itself.
 */
export function assessSnooze(input: SnoozeInput): SnoozeAssessment {
  const resumeAt = addMinutes(input.now, input.snoozeMinutes);
  const deadlineIso = input.departAt ?? input.commitmentStart;
  if (!deadlineIso) {
    return {
      resumeAt: resumeAt.toISOString(),
      minutesRemaining: null,
      slackMinutes: null,
      maxSafeSnoozeMinutes: null,
      risk: 'none',
      message: 'Nothing scheduled this morning. Enjoy the extra rest.',
    };
  }
  const deadline = new Date(deadlineIso);
  const remaining = diffMinutes(deadline, resumeAt);
  const slack = remaining - input.prepMinutes;
  const maxSafe = Math.max(0, diffMinutes(deadline, input.now) - input.prepMinutes);
  const what = input.departAt ? 'before you need to leave' : `before ${input.commitmentTitle ? `“${input.commitmentTitle}”` : 'your first event'} starts`;

  let risk: SnoozeRisk;
  let message: string;
  if (remaining <= 0) {
    risk = 'late';
    message = `Snoozing ${input.snoozeMinutes} min would make you late ${input.departAt ? 'leaving' : 'for your first event'}.`;
  } else if (slack < 0) {
    risk = 'at_risk';
    message = `You'd have ${formatDuration(remaining)} ${what}, but your routine takes ${formatDuration(input.prepMinutes)}.`;
  } else if (slack < TIGHT_SLACK) {
    risk = 'tight';
    message = `You have ${formatDuration(remaining)} remaining ${what}. That's tight.`;
  } else {
    risk = 'ok';
    message = `You have ${formatDuration(remaining)} remaining ${what}.`;
  }
  return {
    resumeAt: resumeAt.toISOString(),
    minutesRemaining: remaining,
    slackMinutes: slack,
    maxSafeSnoozeMinutes: maxSafe,
    risk,
    message,
  };
}
