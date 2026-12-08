/**
 * Local-first app state. Everything Rise needs to plan a morning lives on the
 * device, so it keeps working offline and without an account.
 *
 * Only plain data and simple mutations live here. Scheduling decisions belong
 * to @rise/engine and side effects to src/services.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCalendars } from 'expo-localization';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  isValidTimeZone,
  type AlarmRecord,
  type CalendarEvent,
  type ISODate,
  type Importance,
  type Routine,
  type TravelEstimate,
  type WakeOverride,
  type WakePlan,
  type WakePreferences,
} from '@rise/engine';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface Settings {
  theme: ThemePreference;
  autoSchedule: boolean;
  notifyChanges: boolean;
  significantChangeMinutes: number;
  bedtimeReminder: boolean;
  bedtimeReminderLeadMinutes: number;
  snoozeMinutes: number;
  /** Optional origin for route estimates. Never leaves the device unless a routing server is configured. */
  homeAddress: string;
}

/** Per-event choices the user made in Rise; never written back to the calendar. */
export interface EventAnnotation {
  category?: string | null;
  importance?: Importance;
  wakeRelevant?: boolean;
}

export interface HistoryEntry {
  date: ISODate;
  wakeAt: string;
  bedtimeAt: string;
  basis: WakePlan['basis'];
  confirmedAt: string | null;
}

export interface AlarmLogEntry {
  at: string;
  date: ISODate;
  message: string;
}

export interface RiseState {
  hydrated: boolean;
  onboarded: boolean;
  preferences: WakePreferences;
  routines: Routine[];
  settings: Settings;
  /** null = every calendar on the device. */
  selectedCalendarIds: string[] | null;
  annotations: Record<string, EventAnnotation>;
  manualTravel: TravelEstimate[];
  overrides: Record<ISODate, WakeOverride>;
  alarms: AlarmRecord[];
  alarmLog: AlarmLogEntry[];
  plans: Record<ISODate, WakePlan>;
  cachedEvents: Record<ISODate, CalendarEvent[]>;
  lastSyncAt: string | null;
  syncError: string | null;
  history: HistoryEntry[];

  setHydrated: () => void;
  completeOnboarding: () => void;
  updatePreferences: (p: Partial<WakePreferences>) => void;
  updateSettings: (s: Partial<Settings>) => void;
  upsertRoutine: (r: Routine) => void;
  deleteRoutine: (id: string) => void;
  setSelectedCalendars: (ids: string[] | null) => void;
  annotateEvent: (eventId: string, a: EventAnnotation) => void;
  setManualTravel: (eventId: string, minutes: number | null) => void;
  setOverride: (o: WakeOverride | null, date: ISODate) => void;
  setAlarms: (alarms: AlarmRecord[]) => void;
  logAlarm: (entry: Omit<AlarmLogEntry, 'at'>) => void;
  recordSync: (r: { date: ISODate; plan: WakePlan | null; events: CalendarEvent[] | null; error: string | null }) => void;
  confirmPlan: (date: ISODate) => void;
  resetAll: () => void;
}

export function deviceTimeZone(): string {
  const tz = getCalendars()[0]?.timeZone;
  return tz && isValidTimeZone(tz) ? tz : 'UTC';
}

export const defaultPreferences = (): WakePreferences => ({
  timeZone: deviceTimeZone(),
  defaultPrepMinutes: 45,
  defaultCommuteMinutes: 30,
  commuteMode: 'transit',
  safetyBufferMinutes: 10,
  onlinePrepMinutes: 20,
  targetSleepMinutes: 8 * 60,
  sleepOnsetMinutes: 15,
  weekdayPreferredWake: '08:00',
  weekendPreferredWake: '09:30',
});

const step = (name: string, minutes: number) => ({ id: `${name.toLowerCase().replace(/\s+/g, '-')}-${minutes}`, name, minutes });

/** Starter routines from the product brief; fully editable and deletable. */
export const starterRoutines = (): Routine[] => [
  { id: 'starter-university', name: 'University', categories: ['university'], steps: [step('Shower', 10), step('Breakfast', 15), step('Get dressed', 10), step('Pack bag', 5), step('Leave home', 5)] },
  { id: 'starter-work', name: 'Work', categories: ['work'], isDefault: true, steps: [step('Shower', 10), step('Breakfast', 15), step('Prepare laptop', 5), step('Get dressed', 10)] },
  { id: 'starter-gym', name: 'Gym', categories: ['gym'], steps: [step('Get dressed', 5), step('Prepare gym bag', 5)] },
  { id: 'starter-quick', name: 'Quick morning', steps: [step('Get dressed', 5), step('Breakfast', 10), step('Leave', 5)] },
];

const defaultSettings: Settings = {
  theme: 'system',
  autoSchedule: true,
  notifyChanges: true,
  significantChangeMinutes: 10,
  bedtimeReminder: false,
  bedtimeReminderLeadMinutes: 30,
  snoozeMinutes: 9,
  homeAddress: '',
};

const MAX_HISTORY = 60;
const MAX_LOG = 100;
const CACHE_DAYS = 3;

const initialData = () => ({
  onboarded: false,
  preferences: defaultPreferences(),
  routines: starterRoutines(),
  settings: { ...defaultSettings },
  selectedCalendarIds: null,
  annotations: {},
  manualTravel: [],
  overrides: {},
  alarms: [],
  alarmLog: [],
  plans: {},
  cachedEvents: {},
  lastSyncAt: null,
  syncError: null,
  history: [],
});

export const useRise = create<RiseState>()(
  persist(
    (set) => ({
      hydrated: false,
      ...initialData(),

      setHydrated: () => set({ hydrated: true }),
      completeOnboarding: () => set({ onboarded: true }),
      updatePreferences: (p) => set((s) => ({ preferences: { ...s.preferences, ...p } })),
      updateSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      upsertRoutine: (r) =>
        set((s) => {
          let routines = s.routines.some((x) => x.id === r.id) ? s.routines.map((x) => (x.id === r.id ? r : x)) : [...s.routines, r];
          // Only one default routine.
          if (r.isDefault) routines = routines.map((x) => (x.id === r.id ? x : { ...x, isDefault: false }));
          return { routines };
        }),
      deleteRoutine: (id) => set((s) => ({ routines: s.routines.filter((r) => r.id !== id) })),
      setSelectedCalendars: (ids) => set({ selectedCalendarIds: ids }),
      annotateEvent: (eventId, a) => set((s) => ({ annotations: { ...s.annotations, [eventId]: { ...s.annotations[eventId], ...a } } })),
      setManualTravel: (eventId, minutes) =>
        set((s) => ({
          manualTravel: [...s.manualTravel.filter((t) => t.eventId !== eventId), ...(minutes === null ? [] : [{ eventId, minutes, source: 'manual' as const }])],
        })),
      setOverride: (o, date) =>
        set((s) => {
          const overrides = { ...s.overrides };
          if (o) overrides[date] = o;
          else delete overrides[date];
          return { overrides };
        }),
      setAlarms: (alarms) => set({ alarms }),
      logAlarm: (entry) => set((s) => ({ alarmLog: [{ ...entry, at: new Date().toISOString() }, ...s.alarmLog].slice(0, MAX_LOG) })),
      recordSync: ({ date, plan, events, error }) =>
        set((s) => {
          const plans = plan ? { ...s.plans, [date]: plan } : s.plans;
          const cachedEvents = events ? pruneByDate({ ...s.cachedEvents, [date]: events }, CACHE_DAYS) : s.cachedEvents;
          const history = plan ? upsertHistory(s.history, plan) : s.history;
          return { plans: pruneByDate(plans, 7), cachedEvents, history, syncError: error, lastSyncAt: error ? s.lastSyncAt : new Date().toISOString() };
        }),
      confirmPlan: (date) =>
        set((s) => ({ history: s.history.map((h) => (h.date === date ? { ...h, confirmedAt: new Date().toISOString() } : h)) })),
      resetAll: () => set({ ...initialData(), hydrated: true }),
    }),
    {
      name: 'rise-state-v1',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ hydrated: _h, setHydrated: _s, ...rest }) => rest,
      onRehydrateStorage: () => (state) => state?.setHydrated(),
    },
  ),
);

function pruneByDate<T>(record: Record<ISODate, T>, keep: number): Record<ISODate, T> {
  const keys = Object.keys(record).sort().slice(-keep);
  return Object.fromEntries(keys.map((k) => [k, record[k] as T]));
}

function upsertHistory(history: HistoryEntry[], plan: WakePlan): HistoryEntry[] {
  const existing = history.find((h) => h.date === plan.date);
  const entry: HistoryEntry = { date: plan.date, wakeAt: plan.wakeAt, bedtimeAt: plan.bedtimeAt, basis: plan.basis, confirmedAt: existing && existing.wakeAt === plan.wakeAt ? existing.confirmedAt : null };
  return [...history.filter((h) => h.date !== plan.date), entry].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_HISTORY);
}
