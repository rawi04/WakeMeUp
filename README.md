# Rise (WakeMeUp)

> You plan your day. We plan when you wake up.

Are you tired of waking up late because you forgot to set your alarm? Rise reads your calendar, works out when you need to wake up (first commitment − arrival buffer − travel − morning routine), suggests a bedtime and keeps your alarm in step when plans change.

| | |
|---|---|
| `packages/engine` | Pure TypeScript scheduling engine. Deterministic, explainable, fully tested. |
| `apps/mobile` | Expo SDK 58 / React Native app (Expo Router, strict TypeScript). Local-first. |
| `backend` | Optional FastAPI + PostgreSQL service: accounts, backup, Google Calendar (server), route estimates. |
| `design/` | Design system: [DESIGN.md](design/DESIGN.md) and [design-tokens.json](design/design-tokens.json). |
| `docs/` | [Architecture & risks](docs/ARCHITECTURE.md) · [Platform capabilities (alarms, calendars)](docs/PLATFORM_CAPABILITIES.md) |

> **Alarm reliability, read this first.** Rise currently wakes you with a local notification. It rings on time (exact alarm-clock scheduling on Android), but silent mode, Focus or Do Not Disturb can mute it, so the app labels these alarms **Needs confirmation**. Real system alarms need a native AlarmKit / AlarmManager module, described in [PLATFORM_CAPABILITIES.md](docs/PLATFORM_CAPABILITIES.md).

## Requirements

- Node 20+ and npm 10+
- Python 3.12+ (backend)
- PostgreSQL 15+ (backend, production)
- Xcode or Android Studio for a development build, or EAS Build

## Setup

```bash
npm install                 # installs the engine and the app (npm workspaces)
npm test                    # engine test suite
npm run typecheck           # engine + app
```

### Mobile app

```bash
cd apps/mobile
npx expo run:ios            # or: npx expo run:android — builds a development client
# later: npx expo start
```

Calendar access (`expo-calendar`) is **not available in Expo Go**, so use a development build. In Expo Go the app still runs and shows a clear "not available in this build" state for calendars.

Optional environment variable (`apps/mobile/.env`):

```
EXPO_PUBLIC_API_URL=http://localhost:8000   # enables accounts and route estimates
```

### Backend

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
cp .env.example .env        # set RISE_SECRET_KEY, RISE_TOKEN_ENCRYPTION_KEY, RISE_DATABASE_URL
.venv/bin/alembic upgrade head
.venv/bin/uvicorn app.main:app --reload
.venv/bin/python -m pytest  # API, security and migration tests (SQLite, no services needed)
```

Each optional integration answers **503 with an explanation** until it is configured:

| Feature | Variables | Where to get them |
|---|---|---|
| Sign in with Google | `RISE_GOOGLE_SIGNIN_CLIENT_IDS` | Google Cloud Console → OAuth client IDs (iOS/Android/Web) |
| Google Calendar (server) | `RISE_GOOGLE_OAUTH_CLIENT_ID`, `RISE_GOOGLE_OAUTH_CLIENT_SECRET`, `RISE_TOKEN_ENCRYPTION_KEY` | OAuth client with scopes `calendar.events.readonly` and `calendar.calendarlist.readonly` (needs Google verification for production) |
| Route estimates | `RISE_GOOGLE_MAPS_API_KEY` | Google Maps Platform with the Routes API enabled |

The server refuses to start in `RISE_ENVIRONMENT=production` with the default secret key or with SQLite.

## Definition of done (MVP)

| Requirement | Status |
|---|---|
| Create an account | ✅ email + password (`/auth/register`); Google ID-token sign-in needs a client ID |
| Connect a calendar / retrieve events | ✅ device calendars (Apple; Google through phone accounts); server-side Google needs OAuth credentials |
| Identify the next relevant commitment | ✅ engine |
| Calculate the wake-up time, with an explanation | ✅ engine + plan screen |
| Configure preparation routines | ✅ routines tab and editor |
| Bedtime recommendation | ✅ |
| Schedule an alarm through a supported native integration | ⚠️ notification-based alarms (honestly labelled); a native alarm module is still to build |
| Recalculate when calendar events change | ✅ on launch, foreground, every 15 minutes while open, and on settings changes; ❌ no background refresh yet |
| Prevent duplicate alarms | ✅ engine reconcile + serial queue + DB unique index |
| Handle permission and scheduling errors | ✅ |
| Light and dark mode | ✅ |
| Automated tests and setup docs | ✅ 58 engine tests, 24 backend tests; app typecheck + lint |
