import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Banner, Button, Card, Divider, ListRow, Screen, Section, Segmented, Stepper, Text, TimeField, ToggleRow } from '@/components/ui';
import { Sol } from '@/components/Sol';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { useRise } from '@/state/store';
import { getCalendarPermission, listDeviceCalendars, requestCalendarPermission, type DeviceCalendar, type PermissionState } from '@/services/calendar';
import { getAlarmPermission, getExactAlarmPermission, requestAlarmPermission, requestExactAlarmPermission, systemAlarmsAvailable, type NotificationPermission } from '@/services/alarms';
import { syncUpcoming } from '@/services/planner';
import { COMMUTE_OPTIONS } from '@/lib/format';

const STEPS = ['welcome', 'how', 'calendar', 'routine', 'sleep', 'alerts'] as const;
type Step = (typeof STEPS)[number];

function Progress({ index }: { index: number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.progress} accessible accessibilityLabel={`Step ${index + 1} of ${STEPS.length}`}>
      {STEPS.map((s, i) => (
        <View key={s} style={[styles.progressDot, { backgroundColor: i <= index ? colors.accent : colors.border }]} />
      ))}
    </View>
  );
}

export default function Onboarding() {
  const [step, setStep] = useState<Step>('welcome');
  const index = STEPS.indexOf(step);
  const next = () => setStep(STEPS[Math.min(index + 1, STEPS.length - 1)]!);
  const back = () => setStep(STEPS[Math.max(index - 1, 0)]!);

  const finish = () => {
    useRise.getState().completeOnboarding();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    void syncUpcoming();
    router.replace('/(tabs)');
  };

  const footer = (primary: string, onPrimary: () => void, opts: { skip?: boolean; disabled?: boolean } = {}) => (
    <>
      <Button label={primary} onPress={onPrimary} disabled={opts.disabled} />
      <View style={styles.footerRow}>
        {index > 0 ? <Button label="Back" variant="ghost" size="sm" fullWidth={false} onPress={back} /> : <View />}
        {opts.skip ? <Button label="Skip for now" variant="ghost" size="sm" fullWidth={false} onPress={step === 'alerts' ? finish : next} accessibilityHint="You can change this later in Settings" /> : null}
      </View>
    </>
  );

  switch (step) {
    case 'welcome':
      return (
        <Screen footer={footer('Get started', next)} edges={['top', 'bottom']}>
          <View style={styles.hero}>
            <Sol mood="happy" size={150} />
            <Text variant="caption" color="peachInk">Hi, I’m Sol</Text>
            <Text variant="title1" style={{ fontSize: 38, lineHeight: 42 }}>You plan your day.{'\n'}I’ll plan when you wake up.</Text>
            <Text variant="body" color="textSecondary">I read tomorrow’s calendar, work out when you need to be up, and keep your alarm in step when plans change.</Text>
          </View>
        </Screen>
      );

    case 'how':
      return (
        <Screen title="How Rise works" footer={footer('Continue', next)} edges={['top', 'bottom']}>
          <Progress index={index} />
          <Card padded={false}>
            {[
              ['Finds your first commitment', 'From the calendars you choose. Online meetings and all-day events are handled differently.'],
              ['Works backwards', 'Event time − arrival buffer − travel − your morning routine = your wake-up time.'],
              ['Keeps it current', 'If a meeting moves or is cancelled, Rise recalculates and tells you what changed.'],
            ].map(([title, body], i) => (
              <View key={title}>
                {i > 0 ? <Divider inset={space[4]} /> : null}
                <ListRow title={`${i + 1}. ${title}`} subtitle={body} />
              </View>
            ))}
          </Card>
          <Text variant="footnote" color="textSecondary">Example: lecture 09:00 · 15 min early · 30 min travel · 45 min routine → wake at 07:30.</Text>
        </Screen>
      );

    case 'calendar':
      return <CalendarStep progress={<Progress index={index} />} footer={footer} next={next} />;

    case 'routine':
      return <RoutineStep progress={<Progress index={index} />} footer={footer('Continue', next, { skip: true })} />;

    case 'sleep':
      return <SleepStep progress={<Progress index={index} />} footer={footer('Continue', next, { skip: true })} />;

    case 'alerts':
      return <AlertsStep progress={<Progress index={index} />} footer={footer} finish={finish} />;
  }
}

function CalendarStep({ progress, footer, next }: { progress: React.ReactNode; footer: (p: string, f: () => void, o?: { skip?: boolean }) => React.ReactNode; next: () => void }) {
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const [calendars, setCalendars] = useState<DeviceCalendar[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selected = useRise((s) => s.selectedCalendarIds);
  const setSelected = useRise((s) => s.setSelectedCalendars);

  const load = async () => {
    setError(null);
    try {
      setCalendars(await listDeviceCalendars());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t read your calendars.');
    }
  };

  useEffect(() => {
    void getCalendarPermission().then((p) => {
      setPermission(p);
      if (p === 'granted') void load();
    });
  }, []);

  const connect = async () => {
    const p = await requestCalendarPermission();
    setPermission(p);
    if (p === 'granted') await load();
  };

  const toggle = (id: string, on: boolean) => {
    const all = calendars?.map((c) => c.id) ?? [];
    const current = selected ?? all;
    const nextIds = on ? [...new Set([...current, id])] : current.filter((x) => x !== id);
    setSelected(nextIds.length === all.length ? null : nextIds);
  };

  const connected = permission === 'granted';
  return (
    <Screen title="Connect your calendar" subtitle="Rise only reads events. It never edits, adds or deletes anything." footer={connected ? footer('Continue', next) : footer('Connect calendar', () => void connect(), { skip: true })} edges={['top', 'bottom']}>
      {progress}
      <Card tone="accent">
        <View style={{ gap: space[1] }}>
          <Text variant="headline">What Rise reads</Text>
          <Text variant="callout" color="textSecondary">Event times, titles, locations and status from the calendars you choose, to find your first commitment each day. This stays on your phone.</Text>
        </View>
      </Card>
      {permission === 'unavailable' ? <Banner title="Not available in this build" message="Calendar access needs a Rise development build (Expo Go doesn’t include it). You can continue and connect later." /> : null}
      {permission === 'denied' ? <Banner tone="danger" title="Calendar access is off" message="Allow Rise to read your calendar in Settings." actionLabel="Open Settings" onAction={() => void Linking.openSettings()} /> : null}
      {error ? <Banner tone="danger" title="Couldn’t load calendars" message={error} actionLabel="Retry" onAction={() => void load()} /> : null}
      {connected && calendars ? (
        <Section title="Calendars to watch">
          {calendars.length === 0 ? (
            <Text variant="callout" color="textSecondary">No calendars found on this device. Add an account in your phone’s settings, then come back.</Text>
          ) : (
            <Card padded={false}>
              {calendars.map((c, i) => (
                <View key={c.id}>
                  {i > 0 ? <Divider inset={space[4]} /> : null}
                  <ToggleRow title={c.title} subtitle={c.account} value={selected === null || selected.includes(c.id)} onChange={(v) => toggle(c.id, v)} />
                </View>
              ))}
            </Card>
          )}
        </Section>
      ) : null}
    </Screen>
  );
}

function RoutineStep({ progress, footer }: { progress: React.ReactNode; footer: React.ReactNode }) {
  const prefs = useRise((s) => s.preferences);
  const update = useRise((s) => s.updatePreferences);
  return (
    <Screen title="Your mornings" subtitle="Rough numbers are fine. Rise learns nothing you don’t tell it." footer={footer} edges={['top', 'bottom']}>
      {progress}
      <Card padded={false}>
        <Stepper label="Getting ready" hint="Shower, breakfast, dressing" value={prefs.defaultPrepMinutes} onChange={(v) => update({ defaultPrepMinutes: v })} min={5} max={180} />
        <Divider inset={space[4]} />
        <Stepper label="Arrive early by" value={prefs.safetyBufferMinutes} onChange={(v) => update({ safetyBufferMinutes: v })} max={60} />
      </Card>
      <Section title="Usual commute">
        <Segmented label="Commute method" options={COMMUTE_OPTIONS} value={prefs.commuteMode} onChange={(v) => update({ commuteMode: v })} />
        <Card padded={false}>
          <Stepper label="Typical commute" hint="Used when an event has no route estimate" value={prefs.defaultCommuteMinutes} onChange={(v) => update({ defaultCommuteMinutes: v })} max={180} />
        </Card>
      </Section>
      <Text variant="footnote" color="textSecondary">You can build detailed routines (University, Work, Gym…) in the Routines tab.</Text>
    </Screen>
  );
}

function SleepStep({ progress, footer }: { progress: React.ReactNode; footer: React.ReactNode }) {
  const prefs = useRise((s) => s.preferences);
  const update = useRise((s) => s.updatePreferences);
  return (
    <Screen title="Sleep" subtitle="Rise suggests a bedtime from your wake-up time." footer={footer} edges={['top', 'bottom']}>
      {progress}
      <Card padded={false}>
        <Stepper label="Sleep goal" value={prefs.targetSleepMinutes} onChange={(v) => update({ targetSleepMinutes: v })} min={240} max={720} step={15} />
        <Divider inset={space[4]} />
        <Stepper label="Time to fall asleep" value={prefs.sleepOnsetMinutes} onChange={(v) => update({ sleepOnsetMinutes: v })} max={90} />
      </Card>
      <Section title="Latest wake-up">
        <Card padded={false}>
          <TimeField label="Weekdays" hint="Rise only wakes you earlier when needed" value={prefs.weekdayPreferredWake} onChange={(v) => update({ weekdayPreferredWake: v })} />
          <Divider inset={space[4]} />
          <TimeField label="Weekends" value={prefs.weekendPreferredWake} onChange={(v) => update({ weekendPreferredWake: v })} />
        </Card>
      </Section>
    </Screen>
  );
}

function AlertsStep({ progress, footer, finish }: { progress: React.ReactNode; footer: (p: string, f: () => void, o?: { skip?: boolean }) => React.ReactNode; finish: () => void }) {
  const [notif, setNotif] = useState<NotificationPermission | null>(null);
  const [exact, setExact] = useState<boolean | null>(null);
  const autoSchedule = useRise((s) => s.settings.autoSchedule);
  const updateSettings = useRise((s) => s.updateSettings);

  useEffect(() => {
    void getAlarmPermission().then(setNotif);
    void getExactAlarmPermission().then(setExact);
  }, []);

  const allow = async () => {
    setNotif(await requestAlarmPermission());
  };

  return (
    <Screen title="Alarms" subtitle="Rise needs to be allowed to alert you to wake you up." footer={notif === 'granted' ? footer('Finish', finish) : footer(systemAlarmsAvailable ? 'Allow alarms' : 'Allow notifications', () => void allow(), { skip: true })} edges={['top', 'bottom']}>
      {progress}
      {systemAlarmsAvailable ? (
        <Card tone="accent">
          <View style={{ gap: space[1] }}>
            <Text variant="headline">Real iPhone alarms</Text>
            <Text variant="callout" color="textSecondary">
              Rise sets system alarms that ring even in silent mode or Focus, and when Rise is closed. You can see and stop them like any other alarm.
            </Text>
          </View>
        </Card>
      ) : (
        <Card tone="warning">
          <View style={{ gap: space[1] }}>
            <Text variant="headline">Be aware</Text>
            <Text variant="callout" color="textSecondary">
              {Platform.OS === 'ios'
                ? 'On this iOS version Rise wakes you with a notification. Silent mode and Focus can mute it, so keep a backup alarm in the Clock app.'
                : 'Rise rings using Android’s alarm scheduling, as a notification. Do Not Disturb can still silence it.'}
            </Text>
          </View>
        </Card>
      )}
      {notif === 'denied' ? <Banner tone="danger" title={systemAlarmsAvailable ? 'Alarms are off' : 'Notifications are off'} message={`Turn on ${systemAlarmsAvailable ? 'alarms' : 'notifications'} for Rise in Settings, or Rise can’t wake you.`} actionLabel="Open Settings" onAction={() => void Linking.openSettings()} /> : null}
      {notif === 'granted' ? <Banner tone="accent" title={systemAlarmsAvailable ? 'Alarms allowed' : 'Notifications allowed'} /> : null}
      {Platform.OS === 'android' && exact === false ? (
        <Banner title="Allow exact alarms" message="Without this, Android may ring several minutes late." actionLabel="Allow" onAction={() => void requestExactAlarmPermission().then(setExact)} />
      ) : null}
      <Card padded={false}>
        <ToggleRow title="Set my alarm automatically" subtitle="Rise keeps one wake-up alarm per day in step with your calendar" value={autoSchedule} onChange={(v) => updateSettings({ autoSchedule: v })} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { paddingTop: space[14], gap: space[4] },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between' },
  progress: { flexDirection: 'row', gap: space[1] },
  progressDot: { flex: 1, height: 3, borderRadius: radius.pill },
});
