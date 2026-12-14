import { StyleSheet, View } from 'react-native';
import type { AlarmRecord, AlarmStatus, ExcludedEvent, PlanWarning, PlannedCommitment, WakePlan } from '@rise/engine';
import { Card, Pill, Text, AlarmStatusPill, Divider } from '@/components/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { dayLabel, formatDuration, formatRange, formatTime, relative } from '@/lib/format';

export function autoAlarmFor(alarms: AlarmRecord[], date: string): AlarmRecord | undefined {
  return alarms.find((a) => a.kind === 'auto' && a.date === date);
}

export function alarmStatusOf(alarm: AlarmRecord | undefined): AlarmStatus | 'none' {
  return alarm ? (alarm.enabled ? alarm.status : 'disabled') : 'none';
}

/** A soft, rising sun behind the wake-up time. Purely decorative. */
function SunGlow() {
  const { colors, scheme } = useTheme();
  const o = scheme === 'dark' ? 0.18 : 0.45;
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <View style={[styles.sun, { width: 260, height: 260, top: -120, right: -90, backgroundColor: colors.peach, opacity: o * 0.5 }]} />
      <View style={[styles.sun, { width: 150, height: 150, top: -60, right: -30, backgroundColor: colors.peach, opacity: o }]} />
    </View>
  );
}

/** One-line reason under the wake time. */
export function planReason(plan: WakePlan): string {
  const tz = plan.timeZone;
  const c = plan.decidingCommitment;
  if (plan.basis === 'override') return 'Set manually';
  if (plan.basis === 'preferred' || !c) return c ? `Your usual time · first event ${formatTime(c.start, tz)}` : 'No early commitments · your usual time';
  return c.departAt ? `${c.title} at ${formatTime(c.start, tz)} · leave ${formatTime(c.departAt, tz)}` : `${c.title} at ${formatTime(c.start, tz)} · online`;
}

export function WakeHero({ plan, alarm, now, onPress }: { plan: WakePlan; alarm?: AlarmRecord; now: Date; onPress: () => void }) {
  const tz = plan.timeZone;
  const time = formatTime(plan.wakeAt, tz);
  const label = dayLabel(plan.date, tz, now);
  return (
    <Card
      tone="peach"
      onPress={onPress}
      accessibilityLabel={`${label}, wake up at ${time}, ${relative(plan.wakeAt, now)}. ${planReason(plan)}`}
      accessibilityHint="Shows how this time was calculated"
      style={{ borderRadius: radius.xl, overflow: 'hidden' }}
    >
      <SunGlow />
      <View style={{ gap: space[1], paddingVertical: space[2] }}>
        <View style={styles.between}>
          <Text variant="callout" color="peachInk">{label} · wake up</Text>
          <AlarmStatusPill status={alarmStatusOf(alarm)} />
        </View>
        <Text variant="display" style={{ marginTop: space[2] }}>{time}</Text>
        <Text variant="callout" color="textSecondary">{relative(plan.wakeAt, now)}</Text>
        <View style={{ height: space[3] }} />
        <Text variant="body">{planReason(plan)}</Text>
      </View>
    </Card>
  );
}

const SOURCE_LABEL: Record<string, string> = {
  provider: 'route estimate',
  manual: 'your estimate',
  default: 'your default',
  routine: 'routine',
  'online-default': 'your default',
  preference: 'your setting',
  event: 'calendar',
  user: 'you',
};

export function ExplanationTimeline({ plan }: { plan: WakePlan }) {
  const { colors } = useTheme();
  return (
    <Card>
      <View accessibilityRole="list">
        {plan.explanation.map((step, i) => {
          const last = i === plan.explanation.length - 1;
          const emphasise = step.kind === 'wake' || step.kind === 'override' || step.kind === 'preferred';
          const dot = step.kind === 'bedtime' ? colors.lavender : emphasise ? colors.accent : colors.borderStrong;
          return (
            <View key={`${step.kind}-${i}`} style={styles.step} accessible accessibilityLabel={`${step.label}${step.minutes ? `, ${formatDuration(step.minutes)}` : ''}, ${formatTime(step.at, plan.timeZone)}`}>
              <View style={styles.rail}>
                <View style={[styles.dot, { backgroundColor: dot }]} />
                {!last ? <View style={[styles.line, { backgroundColor: colors.border }]} /> : null}
              </View>
              <View style={{ flex: 1, paddingBottom: last ? 0 : space[4], gap: 2 }}>
                <View style={styles.between}>
                  <Text variant={emphasise ? 'headline' : 'callout'} style={{ flex: 1 }}>{step.label}</Text>
                  <Text variant="headline" style={{ fontVariant: ['tabular-nums'] }}>{formatTime(step.at, plan.timeZone)}</Text>
                </View>
                {step.minutes !== undefined || step.source ? (
                  <Text variant="footnote" color="textSecondary">
                    {[step.minutes !== undefined ? `−${formatDuration(step.minutes)}` : null, step.source ? SOURCE_LABEL[step.source] : null].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

export function CommitmentRow({ c, tz, deciding }: { c: PlannedCommitment; tz: string; deciding?: boolean }) {
  return (
    <View style={styles.commitment} accessible accessibilityLabel={`${c.title}, ${formatRange(c.start, c.end, tz)}, ${c.mode === 'online' ? 'online' : c.location ?? 'no location'}`}>
      <Text variant="headline" style={styles.time}>{formatTime(c.start, tz)}</Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline" numberOfLines={2}>{c.title}</Text>
        <Text variant="footnote" color="textSecondary" numberOfLines={2}>
          {c.mode === 'online' ? 'Online' : c.location ?? 'No location · default commute'}
          {c.mode === 'in_person' ? ` · ${formatDuration(c.travelMinutes)} travel` : ''}
        </Text>
        <View style={{ flexDirection: 'row', gap: space[1], marginTop: 2 }}>
          {deciding ? <Pill label="Sets wake-up" tone="accent" /> : null}
          {c.tentative ? <Pill label="Tentative" tone="warning" /> : null}
        </View>
      </View>
    </View>
  );
}

export function Warnings({ warnings }: { warnings: PlanWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <Card tone="warning">
      <View style={{ gap: space[2] }} accessibilityRole="alert">
        {warnings.map((w, i) => (
          <Text key={`${w.code}-${i}`} variant="callout">{w.message}</Text>
        ))}
      </View>
    </Card>
  );
}

const EXCLUDED_LABEL: Record<ExcludedEvent['reason'], string> = {
  cancelled: 'Cancelled',
  all_day: 'All-day event',
  not_wake_relevant: 'You marked it as not affecting wake-up',
  low_importance: 'Low importance',
  started_previous_day: 'Started the day before',
  night_event: 'Night event (before 04:00)',
  invalid_time: 'Invalid time in calendar',
};

export function ExcludedList({ excluded }: { excluded: ExcludedEvent[] }) {
  if (excluded.length === 0) return null;
  return (
    <Card padded={false}>
      {excluded.map((e, i) => (
        <View key={e.eventId}>
          {i > 0 ? <Divider inset={space[4]} /> : null}
          <View style={{ padding: space[4], gap: 2 }}>
            <Text variant="callout">{e.title}</Text>
            <Text variant="footnote" color="textSecondary">{EXCLUDED_LABEL[e.reason]}</Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] },
  sun: { position: 'absolute', borderRadius: 999 },
  step: { flexDirection: 'row', gap: space[3] },
  rail: { width: 12, alignItems: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
  line: { width: 1, flex: 1, marginTop: 4 },
  commitment: { flexDirection: 'row', gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4] },
  time: { width: 56, fontVariant: ['tabular-nums'] },
});

export { Pill };
