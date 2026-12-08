import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Platform, StyleSheet, Switch, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { addDays, localDate, localTime, type AlarmCapability } from '@rise/engine';
import { AlarmStatusPill, Banner, Button, Card, Divider, EmptyState, ListRow, Screen, Section, Segmented, Text, TimeField } from '@/components/ui';
import { alarmStatusOf } from '@/components/plan';
import { useNow } from '@/hooks/usePlanner';
import { useRise } from '@/state/store';
import { describeCapability, requestAlarmPermission, requestExactAlarmPermission, systemAlarmsAvailable } from '@/services/alarms';
import { addManualAlarm, deleteAlarm, retryAlarms, setAlarmEnabled, syncUpcoming } from '@/services/planner';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { dayLabel, formatTime } from '@/lib/format';

export default function AlarmsScreen() {
  const now = useNow();
  const tz = useRise((s) => s.preferences.timeZone);
  const alarms = useRise((s) => s.alarms);
  const log = useRise((s) => s.alarmLog);
  const { colors } = useTheme();
  const [cap, setCap] = useState<AlarmCapability | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const today = localDate(now, tz);
  const [newDay, setNewDay] = useState<'today' | 'tomorrow'>('tomorrow');
  const [newTime, setNewTime] = useState('07:00');

  const refreshCap = useCallback(() => {
    void describeCapability().then(setCap);
  }, []);
  useFocusEffect(refreshCap);
  useEffect(refreshCap, [refreshCap]);

  const upcoming = alarms.filter((a) => new Date(a.time) > now).sort((a, b) => a.time.localeCompare(b.time));

  const allow = async () => {
    const r = await requestAlarmPermission();
    if (r === 'denied') void Linking.openSettings();
    refreshCap();
    await retryAlarms();
    await syncUpcoming();
  };

  const add = async () => {
    setBusy(true);
    setMessage(null);
    const r = await addManualAlarm(newDay === 'today' ? today : addDays(today, 1), newTime, 'Alarm');
    setBusy(false);
    setMessage(r.ok ? 'Alarm added.' : r.message);
  };

  return (
    <Screen edges={['bottom']}>
      <Section title="How Rise wakes you">
        {cap ? (
          <Card tone={cap.permission !== 'granted' ? 'danger' : cap.guaranteed ? 'accent' : 'warning'}>
            <View style={{ gap: space[2] }}>
              <Text variant="headline">
                {cap.permission !== 'granted' ? (systemAlarmsAvailable ? 'Alarms are off' : 'Notifications are off') : cap.guaranteed ? 'System alarm' : 'Notification alarm'}
              </Text>
              <Text variant="callout" color="textSecondary">{cap.permission !== 'granted' ? `Rise can’t wake you until you allow ${systemAlarmsAvailable ? 'alarms' : 'notifications'}.` : cap.detail}</Text>
              {cap.permission !== 'granted' ? <Button label={systemAlarmsAvailable ? 'Allow alarms' : 'Allow notifications'} size="sm" fullWidth={false} onPress={() => void allow()} /> : null}
              {Platform.OS === 'android' && cap.permission === 'granted' && cap.detail.includes('Exact alarms are off') ? (
                <Button label="Allow exact alarms" size="sm" variant="secondary" fullWidth={false} onPress={() => void requestExactAlarmPermission().then(refreshCap)} />
              ) : null}
            </View>
          </Card>
        ) : null}
      </Section>

      <Section title="Upcoming">
        {upcoming.length === 0 ? (
          <EmptyState title="No alarms" message="Rise sets your wake-up automatically when auto-scheduling is on. You can also add your own below." />
        ) : (
          <Card padded={false}>
            {upcoming.map((a, i) => (
              <View key={a.id}>
                {i > 0 ? <Divider inset={space[4]} /> : null}
                <ListRow
                  title={`${formatTime(a.time, tz)} · ${dayLabel(a.date, tz, now)}`}
                  subtitle={a.kind === 'auto' ? 'Wake-up (automatic)' : a.label ?? 'Manual alarm'}
                  leading={undefined}
                  trailing={
                    <View style={styles.trailing}>
                      <AlarmStatusPill status={alarmStatusOf(a)} />
                      <Switch
                        accessibilityLabel={`${a.kind === 'auto' ? 'Wake-up' : 'Alarm'} at ${formatTime(a.time, tz)}`}
                        value={a.enabled}
                        onValueChange={(v) => void setAlarmEnabled(a.id, v).then((r) => !r.ok && setMessage(r.message))}
                        trackColor={{ true: colors.accent, false: colors.borderStrong }}
                      />
                    </View>
                  }
                  onPress={
                    a.kind === 'manual'
                      ? () =>
                          Alert.alert('Delete alarm?', `${formatTime(a.time, tz)} ${dayLabel(a.date, tz, now)}`, [
                            { text: 'Cancel', style: 'cancel' },
                            { text: 'Delete alarm', style: 'destructive', onPress: () => void deleteAlarm(a.id) },
                          ])
                      : undefined
                  }
                />
              </View>
            ))}
          </Card>
        )}
        {upcoming.some((a) => a.status === 'failed' || a.status === 'requires_permission') ? (
          <Button label="Try scheduling again" variant="secondary" onPress={() => void retryAlarms()} />
        ) : null}
      </Section>

      <Section title="Add an alarm">
        <Segmented label="Day" options={[{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }]} value={newDay} onChange={setNewDay} />
        <Card padded={false}>
          <TimeField label="Time" value={newTime} onChange={setNewTime} />
        </Card>
        <Button label="Add alarm" variant="secondary" loading={busy} onPress={() => void add()} />
        {message ? <Text variant="callout" color="textSecondary" accessibilityLiveRegion="polite">{message}</Text> : null}
      </Section>

      <Section title="History">
        {log.length === 0 ? (
          <Text variant="callout" color="textSecondary">Changes to your alarms will appear here.</Text>
        ) : (
          <Card padded={false}>
            {log.slice(0, 20).map((entry, i) => (
              <View key={`${entry.at}-${i}`}>
                {i > 0 ? <Divider inset={space[4]} /> : null}
                <ListRow title={entry.message} subtitle={`${dayLabel(localDate(new Date(entry.at), tz), tz, now)} ${localTime(new Date(entry.at), tz)}`} />
              </View>
            ))}
          </Card>
        )}
      </Section>

      {cap && !cap.guaranteed ? (
        <Banner title="Why not a real alarm?" message="Native alarms that ignore silent mode need iOS AlarmKit or Android’s alarm-clock API in a native module. Rise’s design supports them; they aren’t built into this version yet." />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  trailing: { alignItems: 'flex-end', gap: space[1] },
});
