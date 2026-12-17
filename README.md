<div align="center">

# Rise ☀︎

**You plan your day. Rise plans when you wake up.**

<img src="docs/images/sol-home.png" alt="Rise home screen: Sol the sun sleeps on the wake-up card, 08:00, alarm set" width="260" />&nbsp;&nbsp;
<img src="docs/images/sol-home-dark.png" alt="The same screen in dark mode" width="260" />

[How it works](#how-it-works) · [Screens](#the-app-step-by-step) · [Meet Sol](#meet-sol) · [What doesn't work yet](#what-doesnt-work-yet) · [Try it](#try-it-yourself) · [Write-up](docs/CASE_STUDY.md)

</div>

Ever set your alarm for 7:00, then realised your first lecture moved to 10:00? Or forgot to set an alarm at all before an early meeting? Rise fixes that. It looks at your calendar, works out when you actually need to get up, and keeps your alarm in step when your plans change.

> **Status:** early development (MVP). It works end-to-end on a development build, but read [what doesn't work yet](#what-doesnt-work-yet) before relying on it to wake you up.

---

## The app, step by step

<table>
  <tr>
    <td align="center" valign="top" width="25%">
      <img src="docs/images/screens/onboarding.png" alt="1 · Say hi to Sol" width="190" /><br />
      <b>1 · Say hi to Sol</b><br />
      <sub>Pick your calendars, usual wake-up time, sleep goal and commute.</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/images/screens/home.png" alt="2 · Home" width="190" /><br />
      <b>2 · Home</b><br />
      <sub>Tomorrow's wake-up time, bedtime and first event. Sol sleeps until the alarm.</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/images/screens/plan.png" alt="3 · Why this time?" width="190" /><br />
      <b>3 · Why this time?</b><br />
      <sub>Tap the time to see every step: commitment, buffer, travel, routine.</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/images/screens/briefing.png" alt="4 · Night-before briefing" width="190" /><br />
      <b>4 · Night-before briefing</b><br />
      <sub>Tomorrow at a glance; confirm the plan and the alarm is set.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%">
      <img src="docs/images/screens/calendar.png" alt="5 · Calendar" width="190" /><br />
      <b>5 · Calendar</b><br />
      <sub>Day or week view of what Rise is watching, with each day's wake-up.</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/images/screens/routines.png" alt="6 · Routines" width="190" /><br />
      <b>6 · Routines</b><br />
      <sub>Timed morning steps per event type, like University or Gym.</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/images/screens/sleep.png" alt="7 · Sleep" width="190" /><br />
      <b>7 · Sleep</b><br />
      <sub>Suggested bedtime, your sleep goal and how consistent the week is.</sub>
    </td>
    <td align="center" valign="top" width="25%">
      <img src="docs/images/screens/wake.png" alt="8 · Wake up" width="190" /><br />
      <b>8 · Wake up</b><br />
      <sub>Sol says good morning. Each snooze shows what it costs before you tap.</sub>
    </td>
  </tr>
</table>

---

## How it works

Rise answers three questions every evening:

1. **When do I need to wake up tomorrow?**
2. **When should I go to bed to get enough sleep?**
3. **What does tomorrow look like?**

It works backwards from your first commitment:

```
  09:00  Lecture starts (from your calendar)
− 15 min  arrive a little early        (your buffer)
− 30 min  travel to campus             (route estimate or your usual commute)
− 45 min  morning routine              (shower, breakfast, get dressed, pack bag)
─────────
  07:30  ⏰ wake up
  23:30  🛏  go to bed for 8 hours of sleep
```

Rise always shows this breakdown, so you can see exactly *why* it picked a time and change it if you want.

### It's smart about your calendar

- **Online vs in person.** A Zoom call at 09:00 needs no commute; a lecture across town does. Rise tells them apart automatically.
- **The earliest need wins.** If a 09:30 meeting across town requires an earlier start than a 09:00 video call, Rise wakes you for the meeting.
- **It ignores what doesn't matter.** Cancelled events, all-day events, last night's party and anything you mark as "doesn't affect my wake-up" are skipped.
- **It never wakes you earlier than needed.** You set your latest preferred wake-up (say 08:00 on weekdays). Rise only goes earlier when your calendar requires it.
- **It keeps up.** If a meeting moves from 09:00 to 10:00, your alarm moves too, and Rise tells you what changed and why.
- **It never makes things up.** If an event has no location or there's no route estimate, Rise uses your default commute *and says so*.

### Other features

| | |
|---|---|
| 🧭 **Morning routines** | "University", "Work", "Gym"… each with timed steps. Assign them to event types or weekdays. |
| 🌙 **Bedtime suggestions** | Based on your wake-up time, sleep goal and how long you take to fall asleep. Optional reminder. |
| 📋 **Night-before briefing** | Tomorrow at a glance: wake-up, bedtime, when to leave, your routine, conflicts and whether the alarm is set. |
| 😴 **Smart snooze** | Before you snooze, Rise shows what it costs: *"You'll have 30 min before you need to leave"*, or a warning if you'd be late. |
| 🌗 **Light and dark mode** | Warm Linen and Candlelight themes, with Sol in both, built for half-asleep eyes. |
| 🔒 **Private by default** | Everything stays on your phone. No account needed. Rise only *reads* your calendar and never changes it. |

---

## Meet Sol

Sol is Rise's little sun, and the face of the app. Sol keeps you company at the two moments you open Rise half asleep: late at night and first thing in the morning.

| Mood | When you see it |
|---|---|
| 😴 **Sleeping** | On the home card until your alarm, and on empty screens. Closed eyes, a drifting "z". |
| 👀 **Awake** | On the wake-up screen: "Good morning, rise and shine." Blinking, rays turning slowly. |
| 😄 **Happy** | Saying hi in onboarding, and on the home card once you're up. |

Sol is drawn in code (no images), never covers text, and holds still when Reduce Motion is on. Type pairs **Bricolage Grotesque** for times and titles with the rounded **Nunito** for reading. Full rules in the [design system](design/DESIGN.md).

<details>
<summary>Earlier Figma mockups (before Sol and the new type)</summary>

![Rise app screens: onboarding, home, wake-up plan, alarms, and dark mode](docs/images/rise-screens.png)

</details>

---

## What doesn't work yet

Being honest about this matters for an alarm app:

- **Real alarms on iPhone (iOS 26+) only.** On iOS 26 and later, Rise sets true system alarms with Apple's AlarmKit, which ring through silent mode and Focus. On older iPhones and on **Android**, alarms are still notifications that **silent mode, Focus or Do Not Disturb can mute**; the app labels them "Needs confirmation" and suggests a backup alarm. The alarm alert only has a Stop button for now; smart snooze is in the app ([details](docs/PLATFORM_CAPABILITIES.md)).
- **No background updates yet.** If an event changes overnight while the app is closed, the alarm updates the next time you open Rise.
- **Google Calendar sign-in inside the app isn't built yet.** Google calendars already on your phone work today (Android: automatically; iPhone: add your Google account in Settings › Calendar › Accounts).
- **Behaviour learning and the AI assistant** ("I need an extra 20 minutes tomorrow") are planned, not built.

---

## Try it yourself

You'll need [Node.js](https://nodejs.org) 20+, and Xcode (iPhone) or Android Studio (Android).

```bash
git clone https://github.com/rawi04/WakeMeUp.git
cd WakeMeUp
npm install

cd apps/mobile
npx expo run:ios        # or: npx expo run:android
```

This builds a development version of the app on your simulator or a connected phone. (The free *Expo Go* app can open Rise too, but it can't read calendars, so you'll see a "not available in this build" message.)

**Optional server.** Rise works without one. The backend adds accounts, backup and live travel times. See [backend setup](#backend-optional).

---

## For developers

### Project layout

```
WakeMeUp/
├── packages/engine/   The brain: pure TypeScript that calculates wake-up plans.
│                      No UI, no phone APIs. Fully unit-tested.
├── apps/mobile/       The app (React Native + Expo). Screens live in src/app/.
├── backend/           Optional API (Python, FastAPI, PostgreSQL).
├── design/            Design system: colours, type, components (DESIGN.md).
└── docs/              Architecture, risks, and what iOS/Android actually allow.
```

The important design rule: **all scheduling logic lives in `packages/engine`**. Screens never calculate times themselves; they call services, which call the engine. That makes the core logic easy to test and reason about.

### Running the checks

```bash
npm test                 # engine tests (58)
npm run typecheck        # engine + app
cd apps/mobile && npx expo lint
```

### Backend (optional)

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env          # then fill in RISE_SECRET_KEY etc.
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload    # API docs at http://localhost:8000/docs
.venv/bin/python -m pytest                 # 24 tests, no database needed
```

Point the app at it with `EXPO_PUBLIC_API_URL=http://localhost:8000` in `apps/mobile/.env`.

Google features (sign-in, server-side calendar sync, travel times) need API keys. Until you add them, those endpoints reply with a clear "not configured" message. The variables are listed in [`backend/.env.example`](backend/.env.example).

### Read more

- [Architecture, design decisions and risks](docs/ARCHITECTURE.md)
- [What alarms and calendars can really do on iOS and Android](docs/PLATFORM_CAPABILITIES.md)
- [Design system](design/DESIGN.md)

### Tech stack

React Native · Expo SDK 58 · Expo Router · TypeScript (strict) · Zustand · Reanimated · Bricolage Grotesque + Nunito — FastAPI · SQLAlchemy 2 · Alembic · PostgreSQL · Pydantic — Vitest · Pytest

---

*"Wake up when you need to. Not earlier, not later."*
