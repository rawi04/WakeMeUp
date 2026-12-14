import { View } from 'react-native';
import { router } from 'expo-router';
import { Banner, Button, Card, Divider, EmptyState, Screen, Section, Skeleton, Text } from '@/components/ui';
import { CommitmentRow, WakeHero, Warnings, alarmStatusOf, autoAlarmFor } from '@/components/plan';
import { useNextPlan, useNow, useRefresh } from '@/hooks/usePlanner';
import { useRise } from '@/state/store';
import { space } from '@/theme/tokens';
import { formatDuration, formatTime } from '@/lib/format';
import { requestAlarmPermission, systemAlarmsAvailable } from '@/services/alarms';
import { retryAlarms, syncUpcoming } from '@/services/planner';

/** A kind word for the time of day. */
function greeting(now: Date): string {
  const h = now.getHours();
  if (h >= 5 && h < 12) return 'Good morning';
  if (h >= 12 && h < 17) return 'Good afternoon';
  if (h >= 17 && h < 22) return 'Good evening';
  return 'Rest well';
}

export default function Home() {
  const now = useNow();
  const plan = useNextPlan(now);
  const alarms = useRise((s) => s.alarms);
  const syncError = useRise((s) => s.syncError);
  const lastSyncAt = useRise((s) => s.lastSyncAt);
  const tz = useRise((s) => s.preferences.timeZone);
  const { refreshing, refresh } = useRefresh();

  if (!plan && !syncError && !lastSyncAt) {
    return (
      <Screen title={greeting(now)} subtitle="Getting tomorrow ready for you…">
        <Card>
          <View style={{ gap: space[3] }} accessibilityLabel="Loading your plan">
            <Skeleton width={120} height={14} />
            <Skeleton width={200} height={60} />
            <Skeleton width="80%" height={14} />
          </View>
        </Card>
        <Skeleton height={72} rounded={16} />
      </Screen>
    );
  }

  const alarm = plan ? autoAlarmFor(alarms, plan.date) : undefined;
  const status = alarmStatusOf(alarm);
  const c = plan?.decidingCommitment ?? null;

  return (
    <Screen
      title={greeting(now)}
      subtitle={status === 'scheduled' ? 'Your alarm is set. You can rest easy.' : 'Here’s how tomorrow is looking.'}
      refreshing={refreshing}
      onRefresh={() => void refresh()}
    >
      {syncError ? (
        <Banner
          tone={plan ? 'warning' : 'danger'}
          title={plan ? 'Using your last calendar sync' : 'Couldn’t read your calendar'}
          message={`${syncError}${lastSyncAt ? ` Last synced ${formatTime(lastSyncAt, tz)}.` : ''}`}
          actionLabel="Retry"
          onAction={() => void refresh()}
        />
      ) : null}

      {plan ? (
        <>
          <WakeHero plan={plan} alarm={alarm} now={now} onPress={() => router.push(`/plan/${plan.date}`)} />

          {(status === 'requires_confirmation' || status === 'requires_permission') && systemAlarmsAvailable ? (
            <Banner
              tone="accent"
              title="Let Rise ring like a real alarm"
              message="Allow alarms once, and your wake-up will ring even in silent mode or Focus."
              actionLabel="Allow alarms"
              onAction={() =>
                void requestAlarmPermission()
                  .then(() => retryAlarms())
                  .then(() => syncUpcoming())
              }
            />
          ) : status === 'requires_confirmation' || status === 'requires_permission' || status === 'failed' || status === 'none' ? (
            <Banner
              tone={status === 'failed' ? 'danger' : 'warning'}
              title={
                status === 'requires_permission' ? 'Rise can’t alert you yet' : status === 'failed' ? 'Alarm wasn’t scheduled' : status === 'none' ? 'No alarm set' : 'A backup alarm, just in case'
              }
              message={
                status === 'requires_permission'
                  ? 'Allow notifications so Rise can wake you.'
                  : status === 'failed'
                    ? 'The system refused the alarm. Check permissions and try again.'
                    : status === 'none'
                      ? 'Automatic alarms are off. Turn them on, or set an alarm yourself.'
                      : 'This alarm is a notification, so silent mode or Focus could mute it. A second alarm in the Clock app keeps you covered.'
              }
              actionLabel="Review alarms"
              onAction={() => router.push('/alarms')}
            />
          ) : null}

          <View style={{ flexDirection: 'row', gap: space[3] }}>
            <Card tone="lavender" style={{ flex: 1 }} onPress={() => router.push('/(tabs)/sleep')} accessibilityLabel={`Bedtime ${formatTime(plan.bedtimeAt, plan.timeZone)}`}>
              <Text variant="caption" color="lavenderInk">BEDTIME</Text>
              <Text variant="title2">{formatTime(plan.bedtimeAt, plan.timeZone)}</Text>
              <Text variant="footnote" color="textSecondary">{formatDuration(plan.plannedSleepMinutes)} sleep</Text>
            </Card>
            <Card tone="accent" style={{ flex: 1 }}>
              <Text variant="caption" color="accentInk">{c?.departAt ? 'LEAVE BY' : 'FIRST EVENT'}</Text>
              <Text variant="title2">{c?.departAt ? formatTime(c.departAt, plan.timeZone) : plan.firstCommitment ? formatTime(plan.firstCommitment.start, plan.timeZone) : '—'}</Text>
              <Text variant="footnote" color="textSecondary" numberOfLines={1}>{c?.departAt ? `${formatDuration(c.travelMinutes)} travel` : plan.firstCommitment?.title ?? 'Nothing scheduled'}</Text>
            </Card>
          </View>

          <Warnings warnings={plan.warnings.filter((w) => w.code !== 'wake_in_past')} />

          <Section title="Schedule" action={<Button label="Calendar" variant="ghost" size="sm" fullWidth={false} onPress={() => router.push('/(tabs)/calendar')} />}>
            {plan.commitments.length === 0 ? (
              <EmptyState title="A gentle start" message="Nothing needs you early, so you can sleep until your usual time." />
            ) : (
              <Card padded={false}>
                {plan.commitments.map((x, i) => (
                  <View key={x.eventId}>
                    {i > 0 ? <Divider inset={space[4]} /> : null}
                    <CommitmentRow c={x} tz={plan.timeZone} deciding={x.eventId === c?.eventId && plan.basis === 'commitment'} />
                  </View>
                ))}
              </Card>
            )}
          </Section>

          <View style={{ gap: space[2] }}>
            <Button label="Review tomorrow" variant="secondary" onPress={() => router.push('/briefing')} accessibilityHint="Opens the night-before briefing" />
            <Button label="Adjust wake-up" variant="ghost" onPress={() => router.push(`/plan/${plan.date}`)} />
          </View>
        </>
      ) : (
        <EmptyState
          title="No plan yet"
          message="Connect a calendar so Rise can work out your wake-up time, or pull down to try again."
          actionLabel="Connect calendar"
          onAction={() => router.push('/settings/calendars')}
        />
      )}
    </Screen>
  );
}
