import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Divider, ListRow, Screen, Section, Segmented, Stepper, Text, TimeField, ToggleRow } from '@/components/ui';
import { deviceTimeZone, useRise, type ThemePreference } from '@/state/store';
import { apiConfigured } from '@/services/api';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, type as typeScale } from '@/theme/tokens';
import { COMMUTE_OPTIONS } from '@/lib/format';

export default function SettingsTab() {
  const prefs = useRise((s) => s.preferences);
  const settings = useRise((s) => s.settings);
  const update = useRise((s) => s.updatePreferences);
  const updateSettings = useRise((s) => s.updateSettings);
  const { colors } = useTheme();
  const [address, setAddress] = useState(settings.homeAddress);
  const deviceTz = deviceTimeZone();

  return (
    <Screen title="Settings">
      <Section title="Account & data">
        <Card padded={false}>
          <ListRow title="Account" subtitle={apiConfigured ? 'Backup and sync' : 'Works on this device without an account'} onPress={() => router.push('/settings/account')} chevron />
          <Divider inset={space[4]} />
          <ListRow title="Calendars" subtitle="Choose which calendars Rise watches" onPress={() => router.push('/settings/calendars')} chevron />
          <Divider inset={space[4]} />
          <ListRow title="Privacy & data" subtitle="What Rise reads, export, delete" onPress={() => router.push('/settings/privacy')} chevron />
        </Card>
      </Section>

      <Section title="Alarms">
        <Card padded={false}>
          <ToggleRow title="Set alarms automatically" subtitle="One wake-up alarm per day, kept in step with your calendar" value={settings.autoSchedule} onChange={(v) => updateSettings({ autoSchedule: v })} />
          <Divider inset={space[4]} />
          <ListRow title="Alarms & permissions" onPress={() => router.push('/alarms')} chevron />
          <Divider inset={space[4]} />
          <ToggleRow title="Tell me when my wake-up changes" value={settings.notifyChanges} onChange={(v) => updateSettings({ notifyChanges: v })} />
          {settings.notifyChanges ? (
            <>
              <Divider inset={space[4]} />
              <Stepper label="Only if it moves by" value={settings.significantChangeMinutes} onChange={(v) => updateSettings({ significantChangeMinutes: v })} min={5} max={60} />
            </>
          ) : null}
          <Divider inset={space[4]} />
          <Stepper label="Default snooze" value={settings.snoozeMinutes} onChange={(v) => updateSettings({ snoozeMinutes: v })} min={1} max={30} step={1} />
        </Card>
      </Section>

      <Section title="Wake-up">
        <Card padded={false}>
          <TimeField label="Latest wake-up, weekdays" value={prefs.weekdayPreferredWake} onChange={(v) => update({ weekdayPreferredWake: v })} />
          <Divider inset={space[4]} />
          <TimeField label="Latest wake-up, weekends" value={prefs.weekendPreferredWake} onChange={(v) => update({ weekendPreferredWake: v })} />
          <Divider inset={space[4]} />
          <Stepper label="Arrive early by" value={prefs.safetyBufferMinutes} onChange={(v) => update({ safetyBufferMinutes: v })} max={60} />
          <Divider inset={space[4]} />
          <Stepper label="Default preparation" hint="When no routine applies" value={prefs.defaultPrepMinutes} onChange={(v) => update({ defaultPrepMinutes: v })} min={5} max={180} />
          <Divider inset={space[4]} />
          <Stepper label="Before online events" value={prefs.onlinePrepMinutes} onChange={(v) => update({ onlinePrepMinutes: v })} max={120} />
        </Card>
      </Section>

      <Section title="Travel">
        <Segmented label="Commute method" options={COMMUTE_OPTIONS} value={prefs.commuteMode} onChange={(v) => update({ commuteMode: v })} />
        <Card padded={false}>
          <Stepper label="Default commute" hint="Used when no route estimate is available" value={prefs.defaultCommuteMinutes} onChange={(v) => update({ defaultCommuteMinutes: v })} max={180} />
        </Card>
        {apiConfigured ? (
          <Card>
            <View style={{ gap: space[2] }}>
              <Text variant="headline">Home address</Text>
              <Text variant="footnote" color="textSecondary">Used as the starting point for route estimates. Sent to the Rise server only when estimating travel.</Text>
              <TextInput
                value={address}
                onChangeText={setAddress}
                onEndEditing={() => updateSettings({ homeAddress: address.trim() })}
                placeholder="Street, city"
                placeholderTextColor={colors.textTertiary}
                accessibilityLabel="Home address"
                autoComplete="street-address"
                style={[styles.input, typeScale.body, { color: colors.text, borderColor: colors.borderStrong, backgroundColor: colors.surface }]}
              />
            </View>
          </Card>
        ) : (
          <Text variant="footnote" color="textSecondary">Live route estimates need a Rise server with a maps key. Until then Rise uses your default commute, or the travel time you set on an event.</Text>
        )}
      </Section>

      <Section title="Time zone">
        <Card padded={false}>
          <ListRow title={prefs.timeZone} subtitle={prefs.timeZone === deviceTz ? 'Matches this device' : `This device is set to ${deviceTz}`} />
          {prefs.timeZone !== deviceTz ? (
            <View style={{ padding: space[4], paddingTop: 0 }}>
              <Button label={`Use ${deviceTz}`} variant="secondary" size="sm" fullWidth={false} onPress={() => update({ timeZone: deviceTz })} />
            </View>
          ) : null}
        </Card>
      </Section>

      <Section title="Appearance">
        <Segmented<ThemePreference>
          label="Theme"
          options={[
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          value={settings.theme}
          onChange={(v) => updateSettings({ theme: v })}
        />
      </Section>

      <Section title="Subscription">
        <Card padded={false}>
          <ListRow title="Early access" subtitle="Rise is free while in development. No payment details are collected." />
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[3], minHeight: 48 },
});
