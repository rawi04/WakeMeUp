/**
 * Alarm adapters (see docs/PLATFORM_CAPABILITIES.md).
 *
 * - iOS 26+: real system alarms through AlarmKit (local module
 *   `modules/rise-alarmkit`). They ring through silent mode and Focus, so the
 *   capability is `guaranteed` once the user allows alarms.
 * - Older iOS, or a build without the module (Expo Go): a time-sensitive local
 *   notification, marked "Needs confirmation".
 * - Android: expo-notifications with `alarmClock` delivery via
 *   AlarmManager.setAlarmClock when exact alarms are allowed. Still a
 *   notification, so Do Not Disturb or a muted channel can silence it.
 *
 * `createAlarmPort()` picks the best one; the engine and UI don't care which.
 */
import * as Notifications from 'expo-notifications';
// AndroidImportance / AndroidNotificationVisibility are re-exported via `export *`,
// which eslint-plugin-import can't follow; they exist at runtime.
/* eslint-disable import/namespace */
import { Platform } from 'react-native';
import type { AlarmCapability, AlarmPort } from '@rise/engine';
import { AlarmKit, type AlarmKitAuthorization } from '../../modules/rise-alarmkit';

export const ALARM_CHANNEL_ID = 'rise-wake';
export const INFO_CHANNEL_ID = 'rise-updates';
const NOTIFICATION_ALARM_PREFIX = 'rise-alarm-';

let configured = false;

export async function configureNotifications(): Promise<void> {
  if (configured) return;
  configured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(ALARM_CHANNEL_ID, {
      name: 'Wake-up alarms',
      description: 'Your wake-up alarm. Keep this channel loud.',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 600, 400, 600, 400, 600],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    await Notifications.setNotificationChannelAsync(INFO_CHANNEL_ID, {
      name: 'Plan updates and bedtime',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
}

export type NotificationPermission = 'granted' | 'denied' | 'undetermined';

export async function getNotificationPermission(): Promise<NotificationPermission> {
  const r = await Notifications.getPermissionsAsync();
  return r.granted ? 'granted' : r.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  const r = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return r.granted ? 'granted' : r.canAskAgain ? 'undetermined' : 'denied';
}

/** Android 12+: exact timing needs SCHEDULE_EXACT_ALARM, denied by default on 14+. Always true elsewhere. */
export async function getExactAlarmPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  return (await Notifications.getExactAlarmPermissionsAsync()).granted;
}

export async function requestExactAlarmPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  return (await Notifications.requestExactAlarmPermissionsAsync()).granted;
}

async function notificationCapability(): Promise<AlarmCapability> {
  const permission = await getNotificationPermission();
  if (Platform.OS === 'android') {
    const exact = await getExactAlarmPermission();
    return {
      mechanism: 'notification',
      permission,
      guaranteed: false,
      detail: exact
        ? 'Rise rings at the exact time using Android’s alarm clock scheduling, as a notification. Do Not Disturb or a muted “Wake-up alarms” channel can still silence it.'
        : 'Exact alarms are off, so Android may deliver Rise’s alarm several minutes late. Allow “Alarms & reminders” for Rise.',
    };
  }
  return {
    mechanism: 'notification',
    permission,
    guaranteed: false,
    detail: 'This iPhone runs an iOS version without system alarms for apps (they need iOS 26), so Rise wakes you with a notification, which silent mode and Focus can mute. Keep a backup alarm in the Clock app.',
  };
}

function createNotificationAlarmPort(): AlarmPort {
  return {
    capability: notificationCapability,
    async schedule({ id, time, label }) {
      await configureNotifications();
      const exact = await getExactAlarmPermission();
      return Notifications.scheduleNotificationAsync({
        identifier: `${NOTIFICATION_ALARM_PREFIX}${id}`,
        content: {
          title: label,
          body: 'Good morning. Open Rise to see your plan, or snooze with context.',
          sound: true,
          interruptionLevel: 'timeSensitive',
          data: { url: '/wake', alarmId: id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: time,
          channelId: ALARM_CHANNEL_ID,
          delivery: exact ? 'alarmClock' : 'bestEffort',
        },
      });
    },
    async cancel(platformId) {
      await Notifications.cancelScheduledNotificationAsync(platformId);
    },
  };
}

/* ------------------------------------------------------------- AlarmKit */

/** True for alarms scheduled as notifications (before AlarmKit, or on the fallback path). */
export function isNotificationAlarm(platformId: string | null): platformId is string {
  return platformId?.startsWith(NOTIFICATION_ALARM_PREFIX) ?? false;
}

/** True when Rise can set real system alarms (iOS 26+ with the native module). */
export const systemAlarmsAvailable = AlarmKit !== null;

function fromAlarmKit(state: AlarmKitAuthorization): NotificationPermission {
  if (state === 'authorized') return 'granted';
  if (state === 'notDetermined') return 'undetermined';
  return 'denied';
}

async function alarmKitCapability(): Promise<AlarmCapability> {
  const permission = fromAlarmKit(await AlarmKit!.getAuthorizationState());
  return {
    mechanism: 'native_alarm',
    permission,
    guaranteed: permission === 'granted',
    detail:
      permission === 'granted'
        ? 'Rise sets real iPhone alarms. They ring even in silent mode or Focus, and when Rise is closed.'
        : 'Allow Rise to set alarms so it can wake you with a real iPhone alarm.',
  };
}

function createAlarmKitPort(kit: NonNullable<typeof AlarmKit>): AlarmPort {
  const legacy = createNotificationAlarmPort();
  return {
    capability: alarmKitCapability,
    schedule: ({ time, label }) => kit.schedule(time.getTime(), label),
    async cancel(platformId) {
      // Alarms set before AlarmKit support were notifications; remove those the old way.
      if (isNotificationAlarm(platformId)) return legacy.cancel(platformId);
      await kit.cancel(platformId);
    },
  };
}

/** The best alarm mechanism this device and build support. */
export function createAlarmPort(): AlarmPort {
  return AlarmKit ? createAlarmKitPort(AlarmKit) : createNotificationAlarmPort();
}

export function describeCapability(): Promise<AlarmCapability> {
  return createAlarmPort().capability();
}

/** Permission for the alarm mechanism in use (AlarmKit or notifications). */
export async function getAlarmPermission(): Promise<NotificationPermission> {
  return AlarmKit ? fromAlarmKit(await AlarmKit.getAuthorizationState()) : getNotificationPermission();
}

/**
 * Asks for whatever Rise needs to wake the user. With AlarmKit, also asks for
 * notifications, which bedtime reminders and plan-change notices still use.
 */
export async function requestAlarmPermission(): Promise<NotificationPermission> {
  if (!AlarmKit) return requestNotificationPermission();
  const state = fromAlarmKit(await AlarmKit.requestAuthorization());
  await requestNotificationPermission().catch(() => undefined);
  return state;
}

/** One-off informational notification (plan changed, bedtime). Not an alarm. */
export async function scheduleInfo(identifier: string, title: string, body: string, at: Date | null): Promise<void> {
  if ((await getNotificationPermission()) !== 'granted') return;
  await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => undefined);
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { title, body, data: { url: '/' } },
    trigger: at ? { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: INFO_CHANNEL_ID } : null,
  });
}

export async function cancelInfo(identifier: string): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => undefined);
}
