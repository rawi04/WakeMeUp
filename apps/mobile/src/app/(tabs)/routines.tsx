import { View } from 'react-native';
import { router } from 'expo-router';
import { routineMinutes } from '@rise/engine';
import { Button, Card, Divider, EmptyState, ListRow, Pill, Screen, Section, Text } from '@/components/ui';
import { useRise } from '@/state/store';
import { space } from '@/theme/tokens';
import { assignmentSummary, formatDuration } from '@/lib/format';

export default function RoutinesTab() {
  const routines = useRise((s) => s.routines);
  const defaultPrep = useRise((s) => s.preferences.defaultPrepMinutes);

  return (
    <Screen title="Routines" subtitle="How long you need between waking up and leaving.">
      {routines.length === 0 ? (
        <EmptyState title="No routines" message={`Rise uses your default preparation time (${formatDuration(defaultPrep)}).`} actionLabel="Create a routine" onAction={() => router.push('/routine/new')} />
      ) : (
        <Card padded={false}>
          {routines.map((r, i) => (
            <View key={r.id}>
              {i > 0 ? <Divider inset={space[4]} /> : null}
              <ListRow
                title={r.name}
                subtitle={`${r.steps.map((s) => s.name).join(' · ')}\n${assignmentSummary(r)}`}
                trailing={<Pill label={formatDuration(routineMinutes(r))} tone={r.isDefault ? 'accent' : 'neutral'} />}
                onPress={() => router.push(`/routine/${r.id}`)}
                chevron
              />
            </View>
          ))}
        </Card>
      )}
      <Button label="New routine" variant="secondary" onPress={() => router.push('/routine/new')} />
      <Section title="How routines are chosen">
        <Text variant="callout" color="textSecondary">
          For each event, Rise uses a routine assigned to the event’s category first, then one assigned to that weekday, then your default. Online events only use a routine assigned to their category.
        </Text>
      </Section>
    </Screen>
  );
}
