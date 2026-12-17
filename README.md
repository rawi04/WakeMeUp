<h1 align="center">Rise ☀︎</h1>

<p align="center"><b>You plan your day. Rise plans when you wake up.</b></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/header-dark.svg">
    <img src="docs/images/readme/header-light.svg" width="100%" alt="Rise's sun mascot sleeps in a nightcap while Rise plans tomorrow backwards: lecture at 09:00, arrive early 08:45, leave at 08:15, morning routine from 07:30. The alarm is set for 07:30 with bedtime at 23:30, then the sun yawns and rises.">
  </picture>
</p>

Ever set your alarm for 7:00, then realised your first lecture moved to 10:00? Or forgot to set an alarm at all before an early meeting? Rise fixes that. It looks at your calendar, works out when you actually need to get up, and keeps your alarm in step when your plans change.

![Rise app screens: onboarding, home, wake-up plan, alarms, and dark mode](docs/images/rise-screens.png)

### Meet Sol ☀︎

Sol is Rise's little sun. Sol sleeps on your home screen until your alarm, wakes up with you, and keeps empty screens company. The type pairs **Bricolage Grotesque** for times and titles with the rounded **Nunito** for reading.

<p align="center">
  <img src="docs/images/sol-home.png" alt="Home: Sol sleeps on the wake-up card until the alarm" width="240" />
  <img src="docs/images/sol-home-dark.png" alt="Home in dark mode" width="240" />
</p>

**→ [Project write-up](docs/CASE_STUDY.md):** what Rise does, the engineering decisions behind it, and what's next.

> **Status:** early development (MVP). It works end-to-end on a development build, but read [what doesn't work yet](#what-doesnt-work-yet) before relying on it to wake you up.

---

<a name="how-it-works"></a>

## <img src="docs/images/readme/sun-awake.svg" width="30" alt=""> How it works

Rise answers three questions every evening:

1. **When do I need to wake up tomorrow?**
2. **When should I go to bed to get enough sleep?**
3. **What does tomorrow look like?**

It works backwards from your first commitment:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/plan-dark.svg">
  <img src="docs/images/readme/plan-light.svg" width="620" alt="Tomorrow, Thursday. 09:00 lecture starts, from your calendar. 08:45 arrive a little early, minus 15 minutes, your buffer. 08:15 travel to campus, leave now, minus 30 minutes, route estimate or your usual commute. 07:30 morning routine, minus 45 minutes: shower, breakfast, get dressed, pack bag. 07:30 wake up, the alarm Rise sets. 23:30 go to bed the night before, for 8 hours of sleep.">
</picture>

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

<a name="what-doesnt-work-yet"></a>

## <img src="docs/images/readme/sun-sleepy.svg" width="30" alt=""> What doesn't work yet

Being honest about this matters for an alarm app:

- **Real alarms on iPhone (iOS 26+) only.** On iOS 26 and later, Rise sets true system alarms with Apple's AlarmKit, which ring through silent mode and Focus. On older iPhones and on **Android**, alarms are still notifications that **silent mode, Focus or Do Not Disturb can mute**; the app labels them "Needs confirmation" and suggests a backup alarm. The alarm alert only has a Stop button for now; smart snooze is in the app ([details](docs/PLATFORM_CAPABILITIES.md)).
- **No background updates yet.** If an event changes overnight while the app is closed, the alarm updates the next time you open Rise.
- **Google Calendar sign-in inside the app isn't built yet.** Google calendars already on your phone work today (Android: automatically; iPhone: add your Google account in Settings › Calendar › Accounts).
- **Behaviour learning and the AI assistant** ("I need an extra 20 minutes tomorrow") are planned, not built.

---

<a name="try-it-yourself"></a>

## <img src="docs/images/readme/sun-wink.svg" width="30" alt=""> Try it yourself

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

<p align="center">
  <img src="docs/images/readme/sun-sleepy.svg" width="48" alt=""><br>
  <i>"Wake up when you need to. Not earlier, not later."</i>
</p>
