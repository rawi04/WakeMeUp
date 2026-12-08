# Platform capabilities: alarms and calendars

This records what each platform actually allows, so Rise never presents a notification as a guaranteed alarm. Expo details were checked against the SDK 58 docs and the installed type definitions. Items marked **verify** could not be confirmed from primary sources during this pass.

## Alarms

### What Rise ships today

`apps/mobile/src/services/alarms.ts` exposes `createAlarmPort()`, which picks the best mechanism the device supports:

| | iOS 26+ (development or store build) | iOS < 26, or Expo Go | Android |
|---|---|---|---|
| Mechanism | **AlarmKit** system alarm through the local module `apps/mobile/modules/rise-alarmkit` | Local notification, `interruptionLevel: 'timeSensitive'` | DATE trigger with `delivery: 'alarmClock'` (AlarmManager.setAlarmClock) when exact-alarm permission is granted, otherwise `bestEffort` |
| Rings exactly on time | Yes | Yes | Yes with exact-alarm permission; may be late without it |
| Bypasses silent mode / Focus | **Yes** (system alarm, full-screen alert, Lock Screen) | **No** | **No.** It is still a notification on the "Wake-up alarms" channel |
| Rings if Rise is closed | Yes | Yes (as a notification) | Yes (as a notification) |
| Status shown in Rise | `scheduled` | `requires_confirmation` ("Needs confirmation") | `requires_confirmation` |

#### The AlarmKit module

`modules/rise-alarmkit` is a local Expo module, picked up automatically by autolinking. Its Swift side is `ios/RiseAlarmKitModule.swift` (written against the iOS 27.2 SDK interface; AlarmKit is weak-linked, so the app still runs on older iOS). It exposes:

| JS | AlarmKit |
|---|---|
| `getAuthorizationState()` / `requestAuthorization()` | `AlarmManager.shared.authorizationState` / `requestAuthorization()` |
| `schedule(fireAtMs, title)` → id | `AlarmManager.shared.schedule(id:configuration:)` with `.fixed(date)` and an alert-only presentation |
| `cancel(id)` | `AlarmManager.shared.cancel(id:)`; succeeds if the alarm is already gone |
| `scheduledIds()` | `AlarmManager.shared.alarms` |

- `NSAlarmKitUsageDescription` is set in `app.json`. Without it, authorization fails.
- Each scheduling gets a fresh UUID, returned as the record's `platformId`.
- Records scheduled as notifications before AlarmKit support (`platformId` starting `rise-alarm-`) are still cancelled through expo-notifications.
- Rise still asks for notification permission on iOS 26+, because bedtime reminders and plan-change notices are notifications.

**Limitations of the current module:**
- The alarm alert has only the system **Stop** control. Snooze-with-context is still in the app (`/wake`), because a countdown/snooze presentation needs a widget extension (Live Activity), and an "Open Rise" button needs an App Intent in the app target. Both are possible next steps.
- Tapping the alarm does not open Rise's wake screen.
- Test on a real device before relying on it: the simulator shows the alert, but sound and Lock Screen behaviour should be checked on hardware.

Required configuration (already in `app.json`):
- **iOS:** `NSAlarmKitUsageDescription`, and the time-sensitive notifications entitlement (for the fallback). Enable the capability for the App ID.
- **Android:** `SCHEDULE_EXACT_ALARM`, `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED`.

Android 12+ requires an "Alarms & reminders" permission for exact alarms. Android 14+ **denies `SCHEDULE_EXACT_ALARM` by default** on new installs. Rise checks it with `getExactAlarmPermissionsAsync()` and asks with `requestExactAlarmPermissionsAsync()`. `USE_EXACT_ALARM` is granted automatically, but Google Play restricts it to alarm-clock and calendar apps. Rise could qualify; that is a policy decision before release.

### Still to build

| Platform | API | Notes |
|---|---|---|
| iOS < 26 | None | No public API lets third-party apps ring like the Clock app. Rise keeps `requires_confirmation` and recommends a backup alarm. |
| Android | `AlarmManager.setAlarmClock()` + a full-screen-intent activity + a foreground service playing alarm audio on `USAGE_ALARM` | Audio on the alarm stream is not muted by notification DND. Full-screen intents on Android 14+ need `USE_FULL_SCREEN_INTENT`, which Play limits to alarm and calling apps. Reschedule after `BOOT_COMPLETED` and `ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`. Would add an `android/` side to the same local module. |

## Calendars

| Source | How Rise reads it | Notes |
|---|---|---|
| Apple Calendar (iOS) | expo-calendar (EventKit), read-only | `NSCalendarsFullAccessUsageDescription` on iOS 17+. **Not available in Expo Go**, so it needs a development build. |
| Google Calendar on Android | expo-calendar (Android CalendarProvider) | Synced Google accounts appear automatically. `WRITE_CALENDAR` is blocked in app.json. |
| Google Calendar on iOS | The user adds the Google account in iOS Settings, after which it appears through EventKit | |
| Google Calendar (server) | `backend/app/services/google.py` | OAuth code exchange with PKCE and read-only scopes. Tokens are Fernet-encrypted at rest. Needs `RISE_GOOGLE_OAUTH_CLIENT_ID/SECRET` and `RISE_TOKEN_ENCRYPTION_KEY`. The mobile OAuth screen isn't wired yet. |

expo-calendar's SDK 58 API is object-oriented: `getCalendars()` and `listEvents(ids, start, end)`. The legacy `getCalendarsAsync` and `getEventsAsync` throw unless imported from `expo-calendar/legacy`.

## Travel

There is no on-device routing. `POST /travel/estimate` calls the **Google Routes API** (`computeRoutes`, field mask `routes.duration`, `arrivalTime` for transit, traffic-aware for driving) with `RISE_GOOGLE_MAPS_API_KEY`. Without it, the endpoint answers 503 and the engine uses the default commute, with a warning.
