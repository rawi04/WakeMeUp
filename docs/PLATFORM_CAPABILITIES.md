# Platform capabilities: alarms and calendars

This records what each platform actually allows, so Rise never presents a notification as a guaranteed alarm. Expo details were checked against the SDK 58 docs and the installed type definitions. Items marked **verify** could not be confirmed from primary sources during this pass.

## Alarms

### What Rise ships today

`apps/mobile/src/services/alarms.ts` implements `AlarmPort` with **expo-notifications**:

| | iOS | Android |
|---|---|---|
| Mechanism | Local notification, `interruptionLevel: 'timeSensitive'` | DATE trigger with `delivery: 'alarmClock'` (AlarmManager.setAlarmClock) when exact-alarm permission is granted, otherwise `bestEffort` |
| Rings exactly on time | Yes | Yes with exact-alarm permission; may be late without it |
| Bypasses silent mode / Focus / DND | **No** (time-sensitive can break through Focus only if the user allows it) | **No.** It is still a notification on the "Wake-up alarms" channel |
| Status shown in Rise | `requires_confirmation` ("Needs confirmation") | `requires_confirmation` |

Required configuration (already in `app.json`):
- **iOS:** the time-sensitive notifications entitlement. Enable the capability for the App ID.
- **Android:** `SCHEDULE_EXACT_ALARM`, `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED`.

Android 12+ requires an "Alarms & reminders" permission for exact alarms. Android 14+ **denies `SCHEDULE_EXACT_ALARM` by default** on new installs. Rise checks it with `getExactAlarmPermissionsAsync()` and asks with `requestExactAlarmPermissionsAsync()`. `USE_EXACT_ALARM` is granted automatically, but Google Play restricts it to alarm-clock and calendar apps. Rise could qualify; that is a policy decision before release.

### What a real alarm needs (next step)

| Platform | API | Notes |
|---|---|---|
| iOS | **AlarmKit** (`AlarmManager`) | iOS 26+, Swift-only. It needs an Info.plist usage description (`NSAlarmKitUsageDescription`, **verify**) and user authorization (`AlarmManager.shared.requestAuthorization()`, **verify**). Alarms appear system-wide and break through silent mode and Focus (**verify** against Apple's documentation). Requires an Expo native module. |
| iOS < 26 | None | No public API lets third-party apps ring like the Clock app. Rise must keep `requires_confirmation` and recommend a backup alarm. |
| Android | `AlarmManager.setAlarmClock()` + a full-screen-intent activity + a foreground service playing alarm audio on `USAGE_ALARM` | Audio on the alarm stream is not muted by notification DND. Full-screen intents on Android 14+ need `USE_FULL_SCREEN_INTENT`, which Play limits to alarm and calling apps. Reschedule after `BOOT_COMPLETED` and `ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`. |

Implementation path: write a local Expo module (`modules/rise-alarm`) that exposes `capability()`, `schedule()` and `cancel()`, and return `guaranteed: true` only where the OS genuinely guarantees ringing. Nothing else needs to change: the engine, `syncDay` and the UI already handle `scheduled` versus `requires_confirmation`.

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
