/**
 * Alarm adapter.
 *
 * What is actually available (see docs/PLATFORM_CAPABILITIES.md):
 * - iOS: true alarms that break through silent mode/Focus need AlarmKit
 *   (iOS 26+, Swift-only). Rise doesn't ship that native module yet, so on iOS
 *   it schedules a time-sensitive local notification and marks the alarm
 *   "Needs confirmation".
 * - Android: expo-notifications can deliver with `alarmClock` precision via
 *   AlarmManager.setAlarmClock when exact-alarm permission is granted, but it
 *   is still a notification: Do Not Disturb or a muted channel can silence it.
 *
 * Therefore `guaranteed` is always false here. A native AlarmPort can replace
 * this adapter without touching the engine or the UI.
 */
import * as Notifications from 'expo-notifications';
// AndroidImportance / AndroidNotificationVisibility are re-exported via `export *`,
// which eslint-plugin-import can't follow; they exist at runtime.
/* eslint-disable import/namespace */
import { Platform } from 'react-native';
import type { AlarmCapability, AlarmPort } from '@rise/engine';

export const ALARM_CHANNEL_ID = 'rise-wake';
export const INFO_CHANNEL_ID = 'rise-updates';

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

export async function describeCapability(): Promise<AlarmCapability> {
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
    detail: 'On iOS, Rise can currently only wake you with a notification, which silent mode and Focus can mute. Keep a backup alarm in the Clock app until native alarms are available.',
  };
}

export function createNotificationAlarmPort(): AlarmPort {
  return {
    capability: describeCapability,
    async schedule({ id, time, label }) {
      await configureNotifications();
      const exact = await getExactAlarmPermission();
      return Notifications.scheduleNotificationAsync({
        identifier: `rise-alarm-${id}`,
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
