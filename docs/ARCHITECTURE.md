# Rise — Architecture

## Overview

Rise is **local-first**. Everything needed to plan a morning (calendar access, the scheduling engine, alarms) runs on the phone, so it works offline and without an account. The backend is optional. It provides accounts and backup, server-side Google Calendar sync, and route estimates that need a secret maps key.

```
┌──────────────────────────── apps/mobile (Expo, React Native) ─────────────────────────────┐
│ Presentation   src/app/* (Expo Router screens)  ·  src/components/ui (design system)      │
│        │ reads store, calls services — no scheduling logic in components                  │
│ Application    src/services/planner.ts  (serial queue: sync, manual alarms, snooze)      │
│        │                         │                           │                            │
│ Integrations   services/calendar.ts   services/alarms.ts   services/api.ts (backend)      │
│                (expo-calendar,        (AlarmKit module,      (travel, account)            │
│                 read-only)             expo-notifications)                                │
│ Persistence    src/state/store.ts (zustand + AsyncStorage) · SecureStore for the API token│
└────────────────────────────────────────────┬──────────────────────────────────────────────┘
                                             │ implements ports
┌────────────────────────── packages/engine (@rise/engine, pure TS) ────────────────────────┐
│ computeWakePlan · reconcileAutoAlarm · syncDay(ports) · assessSnooze · sleepConsistency   │
│ CalendarPort / AlarmPort / TravelPort interfaces · time-zone & DST helpers (Intl only)    │
└───────────────────────────────────────────────────────────────────────────────────────────┘
                                             ▲ same event shape
┌──────────────────────────── backend (FastAPI, SQLAlchemy, PostgreSQL) ────────────────────┐
│ /auth (email+password, Google ID token) · /me (prefs, export, delete) · /routines /plans   │
│ /alarms (DB-level duplicate prevention) · /calendar/google/* (OAuth, read-only) · /travel  │
└───────────────────────────────────────────────────────────────────────────────────────────┘
```

### Layers (as required by the brief)

| Layer | Where |
|---|---|
| 1. Presentation | `apps/mobile/src/app`, `src/components` |
| 2. Application / business logic | `apps/mobile/src/services/planner.ts`, `packages/engine/src/sync.ts` |
| 3. Scheduling engine | `packages/engine` (no React, no platform SDKs, no I/O) |
| 4. Calendar integration | `apps/mobile/src/services/calendar.ts`, `backend/app/services/google.py` |
| 5. Alarm integration | `apps/mobile/src/services/alarms.ts` (`createAlarmPort()`), `apps/mobile/modules/rise-alarmkit` (AlarmKit, Swift) |
| 6. Persistence | `apps/mobile/src/state/store.ts`, `backend/app/models.py` + Alembic |
| 7. Notifications | `apps/mobile/src/services/alarms.ts` (`scheduleInfo`, channels) |

Dependency injection uses the engine's **ports**. `syncDay` receives a `CalendarPort`, an `AlarmPort` and a `TravelPort`. Tests pass fakes, and the app passes the Expo adapters. The AlarmKit module (iOS 26+) plugs in the same way; an Android AlarmManager module would too.

## The scheduling engine

```
wake = commitment start − safety buffer − travel − preparation
```

- It is computed for **every** relevant commitment of the day, and the earliest wake wins. A 09:30 lecture with a 60-minute commute can matter more than a 09:00 video call.
- The result is capped by the user's **preferred latest wake-up**, so Rise wakes you earlier only when something requires it.
- **Online detection:** an explicit flag wins. Otherwise a location with a URL or the word "Zoom"/"Teams" counts as online, as does a conference link with no location. Hybrid events (a physical place plus a link) count as in person, which is the safe choice.
- **Travel:** a manual estimate beats a provider estimate, which beats the default commute. Falling back to the default always produces a warning, so nothing is invented.
- **Routines:** a category match comes first, then the weekday, then the default. Online events only use a routine assigned to their category.
- **Excluded events, each with a stated reason:** cancelled, all-day, marked not wake-relevant, low importance, started the previous day, a night event before `dayBoundary` (04:00), or an invalid time.
- **Time:** all arithmetic is on absolute instants, so it is DST-safe. Wall-clock times are resolved in the user's IANA zone. A non-existent time in a DST gap moves forward; an ambiguous fall-back time picks the earlier occurrence, the safe side for an alarm.
- **Output:** the plan comes with step-by-step `explanation` entries (each with its source), `warnings`, `excluded`, and a `fingerprint` that changes only when the decision changes.
- **Determinism:** `now` is injected and there is no randomness, so the same input always gives the same output.

### Alarm reconciliation (duplicate prevention)

`reconcileAutoAlarm` compares the plan with stored alarm records and returns `create | update | retry | cancel` actions:

- It keeps at most one automatic alarm per date and cancels extras.
- Manual alarms are never touched.
- A user-disabled alarm is never re-enabled. Its time is updated and the change is reported.
- Every time change returns an `AlarmChange` (delta, significance), so the UI can explain it. Rise never changes an alarm silently.

On top of that:
- `applyAlarmActions` cancels the old platform alarm **before** scheduling the new time, so the alarm can't ring twice.
- The app runs every alarm mutation through one **serial queue**, so a pull-to-refresh can't race a foreground sync.
- The backend enforces a **partial unique index** (one `auto` alarm per user per day).

### Failure policy

| Situation | Behaviour |
|---|---|
| Calendar unreadable, no cache | Alarms are left untouched and the error is shown. An empty calendar is never treated as a free morning. |
| Calendar unreadable, cache available | The plan is built from the cache, marked stale and shown with "last synced". |
| Alarm permission missing | Nothing is scheduled. The record is marked `requires_permission`. |
| Only a notification can be scheduled | The record is marked `requires_confirmation`, and the UI recommends a backup alarm. |
| OS rejects scheduling | The record is marked `failed`, a readable error is logged and a retry is offered. |
| Routing provider fails | The default commute is used, with a warning. |

## Project structure

```
packages/engine/      Pure TS scheduling engine + vitest suite (58 tests)
apps/mobile/          Expo SDK 58 app (Expo Router, strict TS)
  src/app/            Routes: onboarding, (tabs)/{index,calendar,sleep,routines,settings},
                      plan/[date], briefing, alarms, wake, routine/[id], settings/*
  src/components/ui/  Design-system primitives
  src/services/       calendar, alarms, api, planner
  src/state/store.ts  Persisted local state
backend/              FastAPI + SQLAlchemy 2 + Alembic + pytest (24 tests)
design/               DESIGN.md + design-tokens.json
docs/                 This file, PLATFORM_CAPABILITIES.md
```

## Technical risks

1. **Alarm reliability (highest).** On iOS 26+ Rise uses AlarmKit system alarms. Elsewhere a notification is not an alarm: silent mode, Focus and Do Not Disturb can mute it, so Rise shows honest status labels and backup-alarm guidance. Android still needs a native module (see PLATFORM_CAPABILITIES.md).
2. **Overnight calendar changes.** The app re-plans on launch, on foreground, every 15 minutes while open, and when settings change. It does **not** re-plan in the background yet. If an event moves at 02:00, the already-scheduled alarm stays until the app is opened. Next step: `expo-background-task` (best effort, OS-throttled) plus server push from Google Calendar watch channels.
3. **Hermes `Intl` with `timeZone`.** The engine relies on `Intl.DateTimeFormat#formatToParts` with IANA zones. Hermes supports this, but it must be checked on low-end Android builds.
4. **Google OAuth verification.** The `calendar.events.readonly` scope is sensitive, so production needs Google's app verification.
5. **Device calendar change detection.** expo-calendar has no change listener, so changes are picked up on the next sync trigger (see risk 2).
6. **Login rate limiting.** It is not implemented in-process; put the API behind a gateway with rate limits before going public.

## MVP plan and status

| Phase | Status |
|---|---|
| 1 Foundation: structure, design system, navigation, auth, DB, preferences | Done |
| 2 Calendar: device calendars (Apple, and Google via Android accounts), calendar UI, server-side Google API | Done. Server Google sync needs OAuth credentials; the mobile OAuth flow isn't wired yet |
| 3 Scheduling: engine, routines, bedtime, explanations | Done |
| 4 Alarms: permission handling, scheduling, updates, errors | Done. iOS 26+ uses AlarmKit; Android and older iOS use notification alarms. Android native module still to build |
| 5 Advanced: briefing, smart snooze, travel (backend), sleep view | Done. Live travel needs a maps key and a server |
| 6 Intelligence: behavioural learning, AI assistant | Not started (see below) |

### Phase 6 design notes (not implemented)

- **Learning:** record `{planned wake, actual "I'm up" time, snoozes}` on the device only, behind an opt-in toggle, with a "Delete learning data" action. Feed adjustments into the engine as an explicit `prepAdjustmentMinutes` input with its own explanation step, never as hidden changes.
- **AI assistant:** an LLM translates text into a typed `PreferenceIntent` (e.g. `{type: 'extra_prep', date, minutes: 20}`). Intents are applied through the same store actions as the UI, then `syncUpcoming()` runs. It gets no direct access to alarms.
