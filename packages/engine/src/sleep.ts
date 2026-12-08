import { localMinuteOfDay, type WallTime } from './time';

export interface SleepConsistency {
  /** Circular standard deviation of bedtimes, in minutes. */
  spreadMinutes: number;
  /** 100 = identical every night, 0 = 90+ min spread. */
  score: number;
  averageBedtime: WallTime;
  nights: number;
}

const DAY = 24 * 60;

/**
 * Consistency of planned bedtimes. Uses circular statistics so 23:50 and
 * 00:10 are 20 minutes apart, not 23 hours 40 minutes.
 * Returns null when fewer than two nights are available.
 */
export function sleepConsistency(bedtimes: readonly string[], timeZone: string): SleepConsistency | null {
  const minutes = bedtimes
    .map((b) => new Date(b))
    .filter((d) => !Number.isNaN(d.getTime()))
    .map((d) => localMinuteOfDay(d, timeZone));
  if (minutes.length < 2) return null;

  let sin = 0;
  let cos = 0;
  for (const m of minutes) {
    const a = (m / DAY) * 2 * Math.PI;
    sin += Math.sin(a);
    cos += Math.cos(a);
  }
  sin /= minutes.length;
  cos /= minutes.length;
  const r = Math.min(1, Math.sqrt(sin * sin + cos * cos));
  const spreadRad = r >= 1 ? 0 : Math.sqrt(-2 * Math.log(r));
  const spreadMinutes = Math.round((spreadRad / (2 * Math.PI)) * DAY);
  const meanMinute = Math.round(((((Math.atan2(sin, cos) / (2 * Math.PI)) * DAY) % DAY) + DAY) % DAY);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    spreadMinutes,
    score: Math.max(0, Math.min(100, Math.round(100 - (spreadMinutes / 90) * 100))),
    averageBedtime: `${pad(Math.floor(meanMinute / 60) % 24)}:${pad(meanMinute % 60)}`,
    nights: minutes.length,
  };
}
