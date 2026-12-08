import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { isISODate, localTime } from '@rise/engine';
import { AlarmStatusPill, Banner, Button, Card, Divider, EmptyState, ListRow, Screen, Section, Stepper, Text, TimeField } from '@/components/ui';
import { ExcludedList, ExplanationTimeline, Warnings, alarmStatusOf, autoAlarmFor } from '@/components/plan';
import { useNow } from '@/hooks/usePlanner';
import { useRise } from '@/state/store';
import { space } from '@/theme/tokens';
import { dayLabel, formatTime } from '@/lib/format';

export default function PlanScreen() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const now = useNow();
  const plan = useRise((s) => (date ? s.plans[date] : undefined));
  const alarms = useRise((s) => s.alarms);
  const override = useRise((s) => (date ? s.overrides[date] : undefined));
  const setOverride = useRise((s) => s.setOverride);
  const manual = useRise((s) => s.manualTravel);
  const setManualTravel = useRise((s) => s.setManualTravel);
  const [showIgnored, setShowIgnored] = useState(false);

  if (!date || !isISODate(date)) {
    return (
      <Screen edges={[]}>
        <EmptyState title="Plan not found" message="This link doesn’t point to a valid day." actionLabel="Go home" onAction={() => router.replace('/(tabs)')} />
      </Screen>
    );
  }
  if (!plan) {
    return (
      <Screen edges={[]}>
        <EmptyState title="No plan for this day yet" message="Rise plans today and tomorrow automatically. Other days are previewed in the Calendar tab." />
      </Screen>
    );
  }

  const tz = plan.timeZone;
  const c = plan.decidingCommitment;
  const manualForDeciding = c ? manual.find((t) => t.eventId === c.eventId) : undefined;
  const alarm = autoAlarmFor(alarms, date);

  return (
    <Screen edges={[]}>
      <View style={{ gap: space[2], paddingTop: space[4] }}>
        <Text variant="callout" color="textSecondary">{dayLabel(date, tz, now)}</Text>
        <Text variant="display">{formatTime(plan.wakeAt, tz)}</Text>
        <AlarmStatusPill status={alarmStatusOf(alarm)} />
        {plan.basis === 'override' ? <Text variant="callout" color="textSecondary">Rise recommends {formatTime(plan.recommendedWakeAt, tz)}.</Text> : null}
      </View>

      <Section title="How Rise worked this out">
        <ExplanationTimeline plan={plan} />
      </Section>

      <Warnings warnings={plan.warnings} />

      <Section title="Change it">
        <Card padded={false}>
          <TimeField
            label={override ? 'Your wake-up time' : 'Set a different time'}
            hint={override ? 'Set manually' : 'Overrides the recommendation for this day only'}
            value={override?.wakeTime ?? localTime(new Date(plan.wakeAt), tz)}
            onChange={(v) => setOverride({ date, wakeTime: v }, date)}
          />
          {override ? (
            <>
              <Divider inset={space[4]} />
              <ListRow title="Use Rise’s recommendation" subtitle={formatTime(plan.recommendedWakeAt, tz)} onPress={() => setOverride(null, date)} />
            </>
          ) : null}
          {c && c.mode === 'in_person' ? (
            <>
              <Divider inset={space[4]} />
              <Stepper
                label={`Travel to ${c.title}`}
                hint={manualForDeciding ? 'Your estimate' : c.travelSource === 'provider' ? 'Route estimate' : 'Your default commute'}
                value={c.travelMinutes}
                onChange={(v) => setManualTravel(c.eventId, v)}
                max={240}
              />
              {manualForDeciding ? (
                <>
                  <Divider inset={space[4]} />
                  <ListRow title="Use automatic travel time" onPress={() => setManualTravel(c.eventId, null)} />
                </>
              ) : null}
            </>
          ) : null}
        </Card>
        {plan.basis !== 'override' ? <Text variant="footnote" color="textSecondary">Changes apply immediately and your alarm updates to match.</Text> : null}
      </Section>

      {plan.excluded.length > 0 ? (
        <Section title="Ignored events" action={<Button label={showIgnored ? 'Hide' : `Show ${plan.excluded.length}`} variant="ghost" size="sm" fullWidth={false} onPress={() => setShowIgnored((v) => !v)} />}>
          {showIgnored ? <ExcludedList excluded={plan.excluded} /> : null}
        </Section>
      ) : null}

      {c?.routineId ? <Button label={`Edit “${c.routineName}” routine`} variant="secondary" onPress={() => router.push(`/routine/${c.routineId}`)} /> : null}
      {alarm?.status === 'failed' || alarm?.status === 'requires_permission' ? (
        <Banner tone="danger" title="This alarm isn’t set" message="Check alarm permissions." actionLabel="Alarms" onAction={() => router.push('/alarms')} />
      ) : null}
    </Screen>
  );
}
