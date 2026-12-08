/**
 * Device calendar adapter (Apple Calendar via EventKit on iOS; the Android
 * calendar provider, which includes synced Google accounts, on Android).
 *
 * Read-only: Rise never creates, edits or deletes the user's events.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Calendar from 'expo-calendar';
import { Platform } from 'react-native';
import type { CalendarEvent, CalendarPort } from '@rise/engine';
import type { EventAnnotation } from '@/state/store';

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unavailable';

export interface DeviceCalendar {
  id: string;
  title: string;
  color: string | null;
  account: string;
}

export class CalendarUnavailableError extends Error {}

/** expo-calendar is not bundled in Expo Go; it needs a development build. */
export function calendarSupported(): boolean {
  return Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
}

export async function getCalendarPermission(): Promise<PermissionState> {
  if (!calendarSupported()) return 'unavailable';
  const r = await Calendar.getCalendarPermissions();
  return r.granted ? 'granted' : r.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestCalendarPermission(): Promise<PermissionState> {
  if (!calendarSupported()) return 'unavailable';
  const r = await Calendar.requestCalendarPermissions();
  return r.granted ? 'granted' : r.canAskAgain ? 'undetermined' : 'denied';
}

export async function listDeviceCalendars(): Promise<DeviceCalendar[]> {
  if (!calendarSupported()) throw new CalendarUnavailableError('Calendar access needs a Rise development build (it is not available in Expo Go).');
  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  return calendars
    .map((c) => ({ id: c.id, title: c.title, color: c.color ?? null, account: c.source?.name ?? c.ownerAccount ?? 'On this device' }))
    .sort((a, b) => a.account.localeCompare(b.account) || a.title.localeCompare(b.title));
}

const URL_RE = /https?:\/\/[^\s<>"]+/i;
const MEETING_HOSTS = /(zoom\.us|meet\.google\.com|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com)/i;

function toIso(value: string | Date): string {
  return (typeof value === 'string' ? new Date(value) : value).toISOString();
}

function mapStatus(s: Calendar.EventStatus | string | undefined): CalendarEvent['status'] {
  if (s === Calendar.EventStatus.CANCELED) return 'cancelled';
  if (s === Calendar.EventStatus.TENTATIVE) return 'tentative';
  return 'confirmed';
}

/** Pull a meeting link from url/notes so online detection works for common providers. */
function conferenceLink(url: string | undefined, notes: string | undefined): string | null {
  if (url && MEETING_HOSTS.test(url)) return url;
  const fromNotes = notes?.match(URL_RE)?.[0];
  return fromNotes && MEETING_HOSTS.test(fromNotes) ? fromNotes : null;
}

export function createDeviceCalendarPort(selectedIds: string[] | null, annotations: Record<string, EventAnnotation>): CalendarPort {
  return {
    async fetchEvents({ start, end }) {
      if (!calendarSupported()) throw new CalendarUnavailableError('Calendar access needs a Rise development build (it is not available in Expo Go).');
      const permission = await getCalendarPermission();
      if (permission !== 'granted') throw new CalendarUnavailableError('Calendar access is turned off for Rise.');

      const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
      const ids = calendars.map((c) => c.id).filter((id) => selectedIds === null || selectedIds.includes(id));
      if (ids.length === 0) return [];

      const events = await Calendar.listEvents(ids, start, end);
      return events.map((e): CalendarEvent => {
        const a = annotations[e.id];
        return {
          id: e.id,
          calendarId: e.calendarId,
          title: e.title || 'Untitled event',
          start: toIso(e.startDate),
          end: toIso(e.endDate),
          allDay: e.allDay,
          location: e.location ?? null,
          conferenceUrl: conferenceLink(e.url, e.notes),
          status: mapStatus(e.status),
          category: a?.category ?? null,
          importance: a?.importance,
          wakeRelevant: a?.wakeRelevant,
        };
      });
    },
  };
}
