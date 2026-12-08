/**
 * JS side of the local `RiseAlarmKit` Expo module (ios/RiseAlarmKitModule.swift).
 *
 * `AlarmKit` is null when the native module isn't in the build (Expo Go,
 * Android, web) or the device runs iOS < 26. Callers fall back to notifications.
 */
import { requireOptionalNativeModule } from 'expo';

export type AlarmKitAuthorization = 'authorized' | 'denied' | 'notDetermined' | 'unavailable';

export interface AlarmKitModule {
  isAvailable(): boolean;
  getAuthorizationState(): Promise<AlarmKitAuthorization>;
  requestAuthorization(): Promise<AlarmKitAuthorization>;
  /** Schedules a one-off alarm; resolves to its AlarmKit id. */
  schedule(fireAtMs: number, title: string): Promise<string>;
  /** Resolves even if the alarm no longer exists. */
  cancel(id: string): Promise<void>;
  scheduledIds(): Promise<string[]>;
}

const native = requireOptionalNativeModule<AlarmKitModule>('RiseAlarmKit');

export const AlarmKit: AlarmKitModule | null = native?.isAvailable() ? native : null;
