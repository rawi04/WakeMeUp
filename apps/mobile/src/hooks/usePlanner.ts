import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { addDays, computeWakePlan, localDate, zonedTimeToInstant, type CalendarEvent, type WakePlan } from '@rise/engine';
import { useRise } from '@/state/store';
import { syncUpcoming } from '@/services/planner';
import { createDeviceCalendarPort } from '@/services/calendar';

const FOREGROUND_REFRESH_MS = 15 * 60_000;

/**
 * Keeps plans fresh while the app is in use: on mount, whenever the app
 * returns to the foreground (the usual moment a calendar has changed), and
 * every 15 minutes while open. Mount once, in the root layout.
 */
export function useAutoSync(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    void syncUpcoming();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncUpcoming();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void syncUpcoming();
    }, FOREGROUND_REFRESH_MS);
    // Re-plan (debounced) when anything that feeds the engine changes.
    let debounce: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = useRise.subscribe((s, prev) => {
      const changed =
        s.preferences !== prev.preferences ||
        s.routines !== prev.routines ||
        s.overrides !== prev.overrides ||
        s.manualTravel !== prev.manualTravel ||
        s.annotations !== prev.annotations ||
        s.selectedCalendarIds !== prev.selectedCalendarIds ||
        s.settings.autoSchedule !== prev.settings.autoSchedule ||
        s.settings.bedtimeReminder !== prev.settings.bedtimeReminder ||
        s.settings.bedtimeReminderLeadMinutes !== prev.settings.bedtimeReminderLeadMinutes ||
        s.settings.homeAddress !== prev.settings.homeAddress;
      if (!changed) return;
      clearTimeout(debounce);
      debounce = setTimeout(() => void syncUpcoming(), 600);
    });
    return () => {
      sub.remove();
      clearInterval(timer);
      clearTimeout(debounce);
      unsubscribe();
    };
  }, [enabled]);
}

/** Manual refresh with loading state, for pull-to-refresh and retry buttons. */
export function useRefresh() {
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await syncUpcoming();
    } finally {
      if (mounted.current) setRefreshing(false);
    }
  }, []);
  return { refreshing, refresh };
}

/** Re-renders every `ms` so countdowns stay current. */
export function useNow(ms = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/**
 * Read-only events for a range of days, for the Calendar tab, plus a preview
 * plan per day computed by the engine (no alarms are touched).
 */
export function useWeek(startDate: string, days: number) {
  const prefs = useRise((s) => s.preferences);
  const routines = useRise((s) => s.routines);
  const selected = useRise((s) => s.selectedCalendarIds);
  const annotations = useRise((s) => s.annotations);
  const manualTravel = useRise((s) => s.manualTravel);
  const overrides = useRise((s) => s.overrides);
  const [nonce, setNonce] = useState(0);
  // Results are tagged with the request they answer; "loading" means the
  // latest result is for an older request. Avoids setState inside the effect body.
  const requestKey = JSON.stringify([startDate, days, prefs.timeZone, selected, annotations, nonce]);
  const [result, setResult] = useState<{ key: string; events: CalendarEvent[] | null; error: string | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    createDeviceCalendarPort(selected, annotations)
      .fetchEvents({ start: zonedTimeToInstant(addDays(startDate, -1), '00:00', prefs.timeZone), end: zonedTimeToInstant(addDays(startDate, days), '04:00', prefs.timeZone) })
      .then(
        (events) => !cancelled && setResult({ key: requestKey, events, error: null }),
        (e: unknown) => !cancelled && setResult((prev) => ({ key: requestKey, events: prev?.events ?? null, error: e instanceof Error ? e.message : 'Couldn’t read your calendar.' })),
      );
    return () => {
      cancelled = true;
    };
    // requestKey captures every input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey]);

  const events = result?.events ?? null;
  const error = result?.key === requestKey ? result.error : null;
  const loading = result?.key !== requestKey;

  const previews = useMemo(() => {
    if (!events) return [];
    const now = new Date();
    return Array.from({ length: days }, (_, i) => {
      const date = addDays(startDate, i);
      return { date, plan: computeWakePlan({ date, events, preferences: prefs, routines, travel: manualTravel, override: overrides[date] ?? null, now }) };
    });
  }, [events, startDate, days, prefs, routines, manualTravel, overrides]);

  return { events, previews, error, loading, reload: () => setNonce((n) => n + 1) };
}

/** The next wake-up that hasn't happened yet (today's, else tomorrow's). */
export function useNextPlan(now: Date): WakePlan | null {
  const plans = useRise((s) => s.plans);
  const tz = useRise((s) => s.preferences.timeZone);
  return useMemo(() => {
    const today = localDate(now, tz);
    const todays = plans[today];
    if (todays && new Date(todays.wakeAt) > now) return todays;
    return plans[addDays(today, 1)] ?? null;
  }, [plans, tz, now]);
}
