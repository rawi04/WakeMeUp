import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { localDate } from '@rise/engine';
import { Button, Card, Divider, ListRow, Pill, Screen, Section, Text } from '@/components/ui';
import { useNow } from '@/hooks/usePlanner';
import { useRise } from '@/state/store';
import { snooze, snoozeOptions } from '@/services/planner';
import { space } from '@/theme/tokens';
import { Sol } from '@/components/Sol';
import { formatTime } from '@/lib/format';

const TONE = { none: 'neutral', ok: 'accent', tight: 'warning', at_risk: 'danger', late: 'danger' } as const;
const RISK_LABEL = { none: 'Free morning', ok: 'On track', tight: 'Tight', at_risk: 'At risk', late: 'Late' } as const;

/** Smart snooze: shows what each snooze costs before the user takes it. */
export default function Wake() {
  const now = useNow(15_000);
  const tz = useRise((s) => s.preferences.timeZone);
  const defaultSnooze = useRise((s) => s.settings.snoozeMinutes);
  const plan = useRise((s) => s.plans[localDate(now, tz)]);
  const logAlarm = useRise((s) => s.logAlarm);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const options = useMemo(() => snoozeOptions(now, [...new Set([5, defaultSnooze, 15])].sort((a, b) => a - b)), [now, defaultSnooze]);
  const c = plan?.decidingCommitment;

  const take = async (minutes: number, message: string) => {
    setBusy(true);
    const r = await snooze(minutes, message);
    setBusy(false);
    if (!r.ok) {
      setError(r.message);
      return;
    }
    // replace (not dismiss): on a cold start from the notification, /wake is the only screen.
    router.replace('/(tabs)');
  };

  const up = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    logAlarm({ date: localDate(now, tz), message: `Up at ${formatTime(now.toISOString(), tz)}` });
    router.replace('/(tabs)');
  };

  return (
    <Screen edges={['bottom']} footer={<Button label="I’m up" onPress={up} />}>
      <View style={{ gap: space[1], paddingTop: space[4] }}>
        <Sol mood="awake" size={130} />
        <Text variant="title2" color="peachInk">Good morning, rise and shine</Text>
        <Text variant="display">{formatTime(now.toISOString(), tz)}</Text>
        {c ? (
          <Text variant="callout" color="textSecondary">
            {c.title} at {formatTime(c.start, tz)}
            {c.departAt ? ` · leave by ${formatTime(c.departAt, tz)}` : ''}
          </Text>
        ) : (
          <Text variant="callout" color="textSecondary">No commitments this morning.</Text>
        )}
      </View>

      <Section title="Snooze">
        <Card padded={false}>
          {options.map(({ minutes, assessment }, i) => (
            <View key={minutes}>
              {i > 0 ? <Divider inset={space[4]} /> : null}
              <ListRow
                title={`${minutes} minutes`}
                subtitle={assessment.message}
                trailing={<Pill label={RISK_LABEL[assessment.risk]} tone={TONE[assessment.risk]} />}
                onPress={busy || assessment.risk === 'late' ? undefined : () => void take(minutes, assessment.message)}
                accessibilityHint={assessment.risk === 'late' ? undefined : 'Snoozes and reminds you after this time'}
              />
            </View>
          ))}
        </Card>
        {options[0]?.assessment.maxSafeSnoozeMinutes !== null && options[0]?.assessment.maxSafeSnoozeMinutes !== undefined ? (
          <Text variant="footnote" color="textSecondary">You can snooze up to {options[0].assessment.maxSafeSnoozeMinutes} min and still finish your routine on time.</Text>
        ) : null}
        {error ? <Text variant="callout" color="danger" accessibilityRole="alert">{error}</Text> : null}
      </Section>
    </Screen>
  );
}
