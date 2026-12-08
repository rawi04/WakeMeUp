import { View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { addDays, localDate, routineMinutes } from '@rise/engine';
import { AlarmStatusPill, Banner, Button, Card, Divider, EmptyState, ListRow, Screen, Section, Text } from '@/components/ui';
import { CommitmentRow, Warnings, alarmStatusOf, autoAlarmFor, planReason } from '@/components/plan';
import { useNow, useRefresh } from '@/hooks/usePlanner';
import { useRise } from '@/state/store';
import { space } from '@/theme/tokens';
import { formatDuration, formatTime } from '@/lib/format';

export default function Briefing() {
  const now = useNow();
  const tz = useRise((s) => s.preferences.timeZone);
  const tomorrow = addDays(localDate(now, tz), 1);
  const plan = useRise((s) => s.plans[tomorrow]);
  const alarms = useRise((s) => s.alarms);
  const routines = useRise((s) => s.routines);
  const history = useRise((s) => s.history.find((h) => h.date === tomorrow));
  const syncError = useRise((s) => s.syncError);
  const confirmPlan = useRise((s) => s.confirmPlan);
  const { refreshing, refresh } = useRefresh();

  if (!plan) {
    return (
      <Screen edges={['bottom']}>
        <EmptyState title="Tomorrow isn’t planned yet" message={syncError ?? 'Pull to refresh once your calendar is connected.'} actionLabel="Refresh" onAction={() => void refresh()} />
      </Screen>
    );
  }

  const alarm = autoAlarmFor(alarms, tomorrow);
  const status = alarmStatusOf(alarm);
  const c = plan.decidingCommitment;
  const routine = c?.routineId ? routines.find((r) => r.id === c.routineId) : undefined;
  const confirmed = !!history?.confirmedAt;

  const confirm = () => {
    confirmPlan(tomorrow);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  return (
    <Screen
      edges={['bottom']}
      refreshing={refreshing}
      onRefresh={() => void refresh()}
      footer={
        confirmed ? (
          <Text variant="callout" color="accentInk" align="center" accessibilityLiveRegion="polite">Plan confirmed. Sleep well.</Text>
        ) : (
          <Button label="Confirm tomorrow’s plan" onPress={confirm} />
        )
      }
    >
      <View style={{ gap: space[1], paddingTop: space[4] }}>
        <Text variant="callout" color="textSecondary">Tomorrow you wake up at</Text>
        <Text variant="display">{formatTime(plan.wakeAt, tz)}</Text>
        <Text variant="callout">{planReason(plan)}</Text>
      </View>

      <Card padded={false}>
        <ListRow title="Go to bed" value={formatTime(plan.bedtimeAt, tz)} subtitle={`${formatDuration(plan.plannedSleepMinutes)} of sleep`} />
        <Divider inset={space[4]} />
        <ListRow title="First commitment" value={plan.firstCommitment ? formatTime(plan.firstCommitment.start, tz) : 'None'} subtitle={plan.firstCommitment?.title} />
        {c?.departAt ? (
          <>
            <Divider inset={space[4]} />
            <ListRow title="Leave home" value={formatTime(c.departAt, tz)} subtitle={`${formatDuration(c.travelMinutes)} travel`} />
          </>
        ) : null}
        <Divider inset={space[4]} />
        <ListRow title="Alarm" trailing={<AlarmStatusPill status={status} />} onPress={() => router.push('/alarms')} chevron />
      </Card>

      {status !== 'scheduled' ? (
        <Banner
          tone={status === 'failed' || status === 'requires_permission' || status === 'none' ? 'danger' : 'warning'}
          title={status === 'requires_confirmation' ? 'Set a backup alarm' : 'Your alarm isn’t set'}
          message={status === 'requires_confirmation' ? 'Rise will notify you, but silent mode or Focus could mute it. Set a backup in the Clock app.' : 'Open Alarms to fix this before you sleep.'}
        />
      ) : null}

      {routine ? (
        <Section title={`Morning routine · ${formatDuration(routineMinutes(routine))}`}>
          <Card padded={false}>
            {routine.steps.map((s, i) => (
              <View key={s.id}>
                {i > 0 ? <Divider inset={space[4]} /> : null}
                <ListRow title={s.name} value={formatDuration(s.minutes)} />
              </View>
            ))}
          </Card>
        </Section>
      ) : c ? (
        <Text variant="callout" color="textSecondary">Getting ready: {formatDuration(c.prepMinutes)} (your default).</Text>
      ) : null}

      <Section title="Tomorrow’s appointments">
        {plan.commitments.length === 0 ? (
          <EmptyState title="Nothing early" message="No commitments need you up before your usual time." />
        ) : (
          <Card padded={false}>
            {plan.commitments.map((x, i) => (
              <View key={x.eventId}>
                {i > 0 ? <Divider inset={space[4]} /> : null}
                <CommitmentRow c={x} tz={tz} deciding={x.eventId === c?.eventId && plan.basis === 'commitment'} />
              </View>
            ))}
          </Card>
        )}
      </Section>

      <Warnings warnings={plan.warnings} />
    </Screen>
  );
}
