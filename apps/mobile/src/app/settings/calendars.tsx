import { useCallback, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Banner, Button, Card, Divider, EmptyState, Screen, Section, Skeleton, Text, ToggleRow } from '@/components/ui';
import { useRise } from '@/state/store';
import { getCalendarPermission, listDeviceCalendars, requestCalendarPermission, type DeviceCalendar, type PermissionState } from '@/services/calendar';
import { space } from '@/theme/tokens';

export default function CalendarsSettings() {
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const [calendars, setCalendars] = useState<DeviceCalendar[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selected = useRise((s) => s.selectedCalendarIds);
  const setSelected = useRise((s) => s.setSelectedCalendars);

  const load = useCallback(async () => {
    setError(null);
    const p = await getCalendarPermission();
    setPermission(p);
    if (p !== 'granted') return;
    try {
      setCalendars(await listDeviceCalendars());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t read your calendars.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const connect = async () => {
    const p = await requestCalendarPermission();
    if (p === 'denied') void Linking.openSettings();
    await load();
  };

  const all = calendars?.map((c) => c.id) ?? [];
  const isOn = (id: string) => selected === null || selected.includes(id);
  const toggle = (id: string, on: boolean) => {
    const current = selected ?? all;
    const next = on ? [...new Set([...current, id])] : current.filter((x) => x !== id);
    setSelected(next.length === all.length ? null : next);
  };

  const byAccount = (calendars ?? []).reduce<Record<string, DeviceCalendar[]>>((acc, c) => {
    (acc[c.account] ??= []).push(c);
    return acc;
  }, {});

  return (
    <Screen edges={['bottom']}>
      {permission === null ? <Skeleton height={120} rounded={16} /> : null}
      {permission === 'unavailable' ? <Banner title="Not available in this build" message="Calendar access needs a Rise development build. Expo Go doesn’t include the calendar module." /> : null}
      {permission === 'undetermined' ? (
        <Card tone="accent">
          <View style={{ gap: space[2] }}>
            <Text variant="headline">Connect your calendar</Text>
            <Text variant="callout" color="textSecondary">Rise reads event times, titles, locations and status to plan your mornings. It never changes your calendar.</Text>
            <Button label="Connect calendar" size="sm" fullWidth={false} onPress={() => void connect()} />
          </View>
        </Card>
      ) : null}
      {permission === 'denied' ? <Banner tone="danger" title="Calendar access is off" message="Allow access in Settings so Rise can plan your mornings." actionLabel="Open Settings" onAction={() => void Linking.openSettings()} /> : null}
      {error ? <Banner tone="danger" title="Couldn’t load calendars" message={error} actionLabel="Retry" onAction={() => void load()} /> : null}

      {permission === 'granted' && calendars ? (
        calendars.length === 0 ? (
          <EmptyState title="No calendars found" message="Add an account in your phone’s settings and it will appear here." />
        ) : (
          Object.entries(byAccount).map(([account, list]) => (
            <Section key={account} title={account}>
              <Card padded={false}>
                {list.map((c, i) => (
                  <View key={c.id}>
                    {i > 0 ? <Divider inset={space[4]} /> : null}
                    <ToggleRow title={c.title} value={isOn(c.id)} onChange={(v) => toggle(c.id, v)} />
                  </View>
                ))}
              </Card>
            </Section>
          ))
        )
      ) : null}

      <Section title="Google Calendar">
        <Text variant="callout" color="textSecondary">
          {Platform.OS === 'android'
            ? 'Google accounts signed in on this phone sync their calendars here automatically.'
            : 'To include Google Calendar, add your Google account in Settings › Calendar › Accounts. It will then appear above.'}
        </Text>
      </Section>
    </Screen>
  );
}
