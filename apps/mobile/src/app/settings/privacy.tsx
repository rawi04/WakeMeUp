import { Alert, Share, View } from 'react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { Button, Card, Divider, ListRow, Screen, Section, Text } from '@/components/ui';
import { useRise } from '@/state/store';
import { space } from '@/theme/tokens';

export default function Privacy() {
  const exportData = async () => {
    const { preferences, routines, settings, selectedCalendarIds, annotations, manualTravel, overrides, alarms, alarmLog, history, plans } = useRise.getState();
    const payload = { exportedAt: new Date().toISOString(), preferences, routines, settings, selectedCalendarIds, annotations, manualTravel, overrides, alarms, alarmLog, history, plans };
    await Share.share({ title: 'Rise data export', message: JSON.stringify(payload, null, 2) });
  };

  const deleteAll = () =>
    Alert.alert('Delete all Rise data on this phone?', 'Your preferences, routines, plans and alarms will be removed, and scheduled Rise alarms cancelled. Your calendar is not affected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete everything',
        style: 'destructive',
        onPress: async () => {
          await Notifications.cancelAllScheduledNotificationsAsync().catch(() => undefined);
          useRise.getState().resetAll();
          router.replace('/onboarding');
        },
      },
    ]);

  return (
    <Screen edges={['bottom']}>
      <Section title="What Rise reads">
        <Card padded={false}>
          <ListRow title="Calendar events" subtitle="Times, titles, locations and status from the calendars you choose, to find your first commitment. Read-only." />
          <Divider inset={space[4]} />
          <ListRow title="Your preferences" subtitle="Routines, sleep goal, commute and wake-up times you enter." />
          <Divider inset={space[4]} />
          <ListRow title="Not collected" subtitle="Rise doesn’t track your location, measure your sleep, or record how you use the app." />
        </Card>
      </Section>

      <Section title="Where it’s stored">
        <Text variant="callout" color="textSecondary">
          On this phone. If you sign in to a Rise server, your preferences and plans are backed up there. Calendar contents stay on the device; only a destination address is sent when you ask for route estimates.
        </Text>
      </Section>

      <Section title="Your data">
        <View style={{ gap: space[2] }}>
          <Button label="Export my data" variant="secondary" onPress={() => void exportData()} />
          <Button label="Delete all data on this phone" variant="danger" onPress={deleteAll} />
        </View>
        <Text variant="footnote" color="textSecondary">To stop calendar access entirely, turn it off for Rise in your phone’s Settings.</Text>
      </Section>
    </Screen>
  );
}
