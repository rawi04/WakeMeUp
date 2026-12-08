import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { localMinuteOfDay, sleepConsistency } from '@rise/engine';
import { Card, Divider, EmptyState, Screen, Section, Stepper, Text, ToggleRow } from '@/components/ui';
import { useNextPlan, useNow } from '@/hooks/usePlanner';
import { useRise } from '@/state/store';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { formatDuration, formatTime, relative, shortDay } from '@/lib/format';

export default function SleepTab() {
  const now = useNow();
  const plan = useNextPlan(now);
  const prefs = useRise((s) => s.preferences);
  const settings = useRise((s) => s.settings);
  const history = useRise((s) => s.history);
  const update = useRise((s) => s.updatePreferences);
  const updateSettings = useRise((s) => s.updateSettings);
  const { colors } = useTheme();

  const week = history.slice(-7);
  const consistency = useMemo(() => sleepConsistency(week.map((h) => h.bedtimeAt), prefs.timeZone), [week, prefs.timeZone]);

  return (
    <Screen title="Sleep" subtitle="Bedtimes planned from your wake-up times.">
      {plan ? (
        <Card tone="lavender">
          <View style={{ gap: space[1] }} accessible accessibilityLabel={`Suggested bedtime ${formatTime(plan.bedtimeAt, plan.timeZone)}, ${relative(plan.bedtimeAt, now)}`}>
            <Text variant="caption" color="lavenderInk">SUGGESTED BEDTIME</Text>
            <Text variant="display" style={{ fontSize: 48, lineHeight: 52 }}>{formatTime(plan.bedtimeAt, plan.timeZone)}</Text>
            <Text variant="callout" color="textSecondary">
              {relative(plan.bedtimeAt, now)} · {formatDuration(plan.plannedSleepMinutes)} before your {formatTime(plan.wakeAt, plan.timeZone)} wake-up
              {prefs.sleepOnsetMinutes ? `, plus ${prefs.sleepOnsetMinutes} min to fall asleep` : ''}
            </Text>
          </View>
        </Card>
      ) : (
        <EmptyState title="No bedtime yet" message="Rise suggests a bedtime once it has a wake-up plan." />
      )}

      <Section title="This week">
        {week.length < 2 ? (
          <EmptyState title="Not enough nights yet" message="Consistency appears after Rise has planned two or more nights." />
        ) : (
          <Card>
            <View style={{ gap: space[3] }}>
              <View style={styles.between}>
                <View>
                  <Text variant="caption" color="textSecondary">CONSISTENCY</Text>
                  <Text variant="title2">{consistency ? `${consistency.score}/100` : '—'}</Text>
                </View>
                {consistency ? (
                  <Text variant="footnote" color="textSecondary" align="right">
                    Avg bedtime {consistency.averageBedtime}{'\n'}±{consistency.spreadMinutes} min
                  </Text>
                ) : null}
              </View>
              <View style={styles.bars} accessibilityLabel="Planned bedtimes for recent nights">
                {week.map((h) => {
                  // Map 20:00 → 0 … 02:00 → 360 so later bedtimes draw taller bars.
                  const minutes = (localMinuteOfDay(new Date(h.bedtimeAt), prefs.timeZone) - 20 * 60 + 24 * 60) % (24 * 60);
                  const pct = Math.max(0.08, Math.min(1, minutes / 360));
                  return (
                    <View key={h.date} style={styles.barCol} accessible accessibilityLabel={`${shortDay(h.date)} bedtime ${formatTime(h.bedtimeAt, prefs.timeZone)}`}>
                      <View style={[styles.barTrack, { backgroundColor: colors.surfaceMuted }]}>
                        <View style={{ height: `${pct * 100}%`, backgroundColor: colors.lavender, borderRadius: radius.sm }} />
                      </View>
                      <Text variant="caption" color="textSecondary">{shortDay(h.date).slice(0, 2)}</Text>
                    </View>
                  );
                })}
              </View>
              {consistency && consistency.spreadMinutes > 45 ? (
                <Text variant="callout" color="textSecondary">Your bedtimes vary by about {consistency.spreadMinutes} minutes. A steadier bedtime usually makes early mornings easier.</Text>
              ) : null}
            </View>
          </Card>
        )}
        <Text variant="footnote" color="textSecondary">These are planned times. Rise doesn’t measure your actual sleep.</Text>
      </Section>

      <Section title="Goals">
        <Card padded={false}>
          <Stepper label="Sleep goal" value={prefs.targetSleepMinutes} onChange={(v) => update({ targetSleepMinutes: v })} min={240} max={720} step={15} />
          <Divider inset={space[4]} />
          <Stepper label="Time to fall asleep" value={prefs.sleepOnsetMinutes} onChange={(v) => update({ sleepOnsetMinutes: v })} max={90} />
        </Card>
      </Section>

      <Section title="Reminders">
        <Card padded={false}>
          <ToggleRow title="Bedtime reminder" subtitle="A gentle notification before bedtime" value={settings.bedtimeReminder} onChange={(v) => updateSettings({ bedtimeReminder: v })} />
          {settings.bedtimeReminder ? (
            <>
              <Divider inset={space[4]} />
              <Stepper label="Remind me" value={settings.bedtimeReminderLeadMinutes} onChange={(v) => updateSettings({ bedtimeReminderLeadMinutes: v })} min={5} max={120} format={(v) => `${v} min before`} />
            </>
          ) : null}
        </Card>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  bars: { flexDirection: 'row', gap: space[2], height: 120, alignItems: 'flex-end' },
  barCol: { flex: 1, alignItems: 'center', gap: space[1], height: '100%' },
  barTrack: { flex: 1, width: '100%', borderRadius: radius.sm, justifyContent: 'flex-end', overflow: 'hidden' },
});
