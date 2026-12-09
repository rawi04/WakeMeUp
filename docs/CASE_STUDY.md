# Rise: project write-up

**Rise is a mobile app that sets your alarm from your calendar.** It finds your first commitment of the day, works backwards through travel time and your morning routine, and keeps the alarm in step when plans change.

| | |
|---|---|
| **Stack** | React Native + Expo (TypeScript, strict), Swift (iOS AlarmKit), FastAPI + PostgreSQL (Python) |
| **Size** | ~1,250 lines of scheduling engine, ~3,800 lines of app across 15 screens, ~1,300 lines of backend, a 106-line native iOS module |
| **Tests** | 58 engine tests (Vitest), 24 API tests (Pytest) |
| **Status** | Working MVP on iOS (development build). Android uses notification alarms. |

---

## The problem

Alarm apps don't know what your day looks like. You set 7:00 every weekday, then:

- your first lecture moves to 10:00, and you get up three hours early for nothing;
- a meeting is added at 8:30 across town, and 7:00 is now too late;
- you forget to set an alarm at all before an unusual early start.

Your calendar already holds the information needed to answer "when do I need to get up?". Rise connects the two.

## What it does

![Rise screens: onboarding, home, how the wake-up time was worked out, alarms, and dark mode](images/rise-screens.png)

*Mockups designed in Figma from the app's own design tokens (colours, type scale, spacing), with light and dark themes.*

```
  09:00  Lecture starts           (from the calendar)
− 15 min  arrive a little early   (buffer)
− 30 min  travel                  (route estimate or usual commute)
− 45 min  morning routine         (shower, breakfast, pack bag)
─────────
  07:30  wake up      ·      23:30  go to bed for 8 h of sleep
```

- Checks **every** commitment of the day and picks the one that needs the earliest start. A 09:30 meeting across town can matter more than a 09:00 video call.
- Never wakes you earlier than your preferred time unless the calendar requires it.
- Re-plans when events move and **says what changed and why**. The alarm is never changed silently.
- Shows its reasoning step by step, so the time is never a black box.
- Includes morning routines, bedtime suggestions, a night-before briefing and a "smart snooze" that tells you what a snooze will cost you.

## Engineering decisions

**1. The scheduling logic is a pure, tested library.**
All decisions live in [`packages/engine`](../packages/engine): plain TypeScript with no UI, no phone APIs and no clock (`now` is passed in). The same input always gives the same alarm, which is why there are 58 deterministic tests. They cover cases such as overlapping events, cancelled events, online vs in-person meetings, and daylight-saving changes.

**2. Ports and adapters, so platforms can be swapped.**
The engine talks to `CalendarPort`, `AlarmPort` and `TravelPort` interfaces. The app plugs in real adapters; tests plug in fakes. The payoff was concrete: real iOS alarms (below) were added later **without changing the engine or the UI**.

**3. Time handling that is safe for an alarm.**
All maths is done on absolute instants, and wall-clock times are resolved in the user's time zone with built-in `Intl` APIs, with no date library. On the night clocks go forward, a 02:30 alarm doesn't exist, so it moves to the next valid minute. On the night they go back, an ambiguous time picks the *earlier* occurrence, because waking early is safer than waking late.

**4. No duplicate or ghost alarms.**
A reconciliation step compares the plan with the alarms already set, and outputs create / update / cancel actions. It keeps at most one automatic alarm per day and never touches alarms the user set by hand. The old alarm is cancelled before the new one is scheduled, and all changes run through one serial queue, so a pull-to-refresh can't race a background sync. The backend enforces the same rule with a partial unique index in PostgreSQL.

**5. Honesty about what the phone allows.**
A notification is not an alarm: silent mode and Focus can mute it. Rather than pretend, Rise labels each alarm "Scheduled" or "Needs confirmation" and suggests a backup when it can't guarantee it. The limits of each platform were researched and written up in [PLATFORM_CAPABILITIES.md](PLATFORM_CAPABILITIES.md).

**6. Real system alarms with a native Swift module.**
On iOS 26+, Rise uses Apple's **AlarmKit** through a small local Expo module ([`modules/rise-alarmkit`](../apps/mobile/modules/rise-alarmkit)), written against the SDK's interface. These alarms ring through silent mode, and alarms already set as notifications are upgraded automatically: the new alarm is set before the old one is removed, so there is never a gap.

**7. Local-first and private.**
Everything works offline with no account. Calendar access is read-only. The optional backend adds accounts, backup and live travel times, with hashed passwords (scrypt), encrypted OAuth tokens (Fernet), JWT auth, and data export and delete endpoints.

## Problems worth mentioning

- **Calendar unreachable ≠ free morning.** If the calendar can't be read, Rise falls back to the last known events and marks the plan stale. It never treats "no data" as "no events", which would quietly move the alarm later.
- **Retry loops.** A review found that a failed alarm whose time had passed would be retried forever. It is now marked as failed once, with a clear message, and has a test.
- **Account takeover risk.** Google sign-in could have linked an existing email to a different Google identity. It now refuses with a conflict.
- **Accessibility.** The brand's grey and sage colours fail WCAG AA for body text (3.3:1 and 2.4:1), so the design system adds darker text variants that pass (4.5:1 and up).

## What's next

- Background re-planning when the calendar changes overnight (today it updates when the app opens).
- A native Android alarm module, the counterpart of the iOS one.
- Snooze and "open Rise" buttons on the alarm screen itself (needs a widget extension).
- Learning from how long the user actually takes to get ready, as an opt-in, explained adjustment.

## Run it

See the [README](../README.md#try-it-yourself). In short: `npm install`, then `cd apps/mobile && npx expo run:ios`.
