import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { addDays, localDate, type CalendarEvent, type WakePlan } from '@rise/engine';
import { Banner, Button, Card, Divider, EmptyState, ListRow, Pill, Screen, Section, Segmented, Skeleton, Stepper, Text, ToggleRow } from '@/components/ui';
import { useNow, useWeek } from '@/hooks/usePlanner';
import { useRise } from '@/state/store';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { dayLabel, formatRange, formatTime, shortDay } from '@/lib/format';

const DAYS = 7;

export default function CalendarTab() {
  const now = useNow(60_000);
  const tz = useRise((s) => s.preferences.timeZone);
  const today = localDate(now, tz);
  const [mode, setMode] = useState<'day' | 'week'>('day');
  const [day, setDay] = useState(today);
  const { events, previews, error, loading, reload } = useWeek(today, DAYS);
  const { colors } = useTheme();

  const preview = previews.find((p) => p.date === day)?.plan ?? null;

  return (
    <Screen title="Calendar" refreshing={loading && !!events} onRefresh={reload}>
      <Segmented label="View" options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }]} value={mode} onChange={setMode} />

      {error ? (
        <Banner
          tone="danger"
          title="Couldn’t read your calendar"
          message={error}
          actionLabel={error.includes('turned off') ? 'Calendar settings' : 'Retry'}
          onAction={error.includes('turned off') ? () => router.push('/settings/calendars') : reload}
        />
      ) : null}

      {loading && !events ? (
        <View style={{ gap: space[3] }} accessibilityLabel="Loading events">
          <Skeleton height={44} rounded={12} />
          <Skeleton height={72} rounded={16} />
          <Skeleton height={72} rounded={16} />
        </View>
      ) : null}

      {events && mode === 'day' ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space[2] }} accessibilityRole="tablist">
            {Array.from({ length: DAYS }, (_, i) => addDays(today, i)).map((d) => {
              const selected = d === day;
              return (
                <Pressable
                  key={d}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  accessibilityLabel={dayLabel(d, tz, now)}
                  onPress={() => setDay(d)}
                  style={[styles.chip, { backgroundColor: selected ? colors.inverse : colors.surface, borderColor: selected ? colors.inverse : colors.border }]}
                >
                  <Text variant="caption" style={{ color: selected ? colors.onInverse : colors.textSecondary }}>{shortDay(d)}</Text>
                  <Text variant="headline" style={{ color: selected ? colors.onInverse : colors.text }}>{Number(d.slice(8))}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {preview ? <DayView date={day} plan={preview} events={events} /> : null}
        </>
      ) : null}

      {events && mode === 'week' ? (
        <Card padded={false}>
          {previews.map(({ date, plan }, i) => (
            <View key={date}>
              {i > 0 ? <Divider inset={space[4]} /> : null}
              <ListRow
                title={`${dayLabel(date, tz, now)} · ${formatTime(plan.wakeAt, tz)}`}
                subtitle={
                  plan.firstCommitment
                    ? `${plan.commitments.length} commitment${plan.commitments.length === 1 ? '' : 's'} · first ${formatTime(plan.firstCommitment.start, tz)} ${plan.firstCommitment.title}`
                    : 'No commitments'
                }
                trailing={plan.warnings.some((w) => w.code === 'overlap') ? <Pill label="Conflict" tone="danger" /> : undefined}
                onPress={() => {
                  setDay(date);
                  setMode('day');
                }}
                chevron
              />
            </View>
          ))}
        </Card>
      ) : null}

      <Button label="Connected calendars" variant="ghost" onPress={() => router.push('/settings/calendars')} />
    </Screen>
  );
}

function DayView({ date, plan, events }: { date: string; plan: WakePlan; events: CalendarEvent[] }) {
  const tz = plan.timeZone;
  const [open, setOpen] = useState<string | null>(null);
  const dayEvents = useMemo(
    () => events.filter((e) => localDate(new Date(e.start), tz) === date).sort((a, b) => a.start.localeCompare(b.start)),
    [events, date, tz],
  );

  return (
    <>
      <Card onPress={() => router.push(`/plan/${date}`)} accessibilityHint="Shows the full calculation">
        <View style={styles.between}>
          <View>
            <Text variant="caption" color="textSecondary">WAKE UP</Text>
            <Text variant="title2">{formatTime(plan.wakeAt, tz)}</Text>
          </View>
          <Text variant="footnote" color="textSecondary">Preview · tap for details</Text>
        </View>
      </Card>

      {plan.warnings.filter((w) => w.code === 'overlap').map((w, i) => (
        <Banner key={i} tone="danger" title="Schedule conflict" message={w.message} />
      ))}

      <Section title="Events">
        {dayEvents.length === 0 ? (
          <EmptyState title="Nothing scheduled" message="No events in the calendars Rise is watching for this day." />
        ) : (
          <Card padded={false}>
            {dayEvents.map((e, i) => {
              const commitment = plan.commitments.find((c) => c.eventId === e.id);
              const excluded = plan.excluded.find((x) => x.eventId === e.id);
              const deciding = plan.decidingCommitment?.eventId === e.id && plan.basis === 'commitment';
              return (
                <View key={e.id}>
                  {i > 0 ? <Divider inset={space[4]} /> : null}
                  <ListRow
                    title={e.title}
                    subtitle={[e.allDay ? 'All day' : formatRange(e.start, e.end, tz), commitment ? (commitment.mode === 'online' ? 'Online' : commitment.location ?? 'No location') : null].filter(Boolean).join(' · ')}
                    trailing={deciding ? <Pill label="Sets wake-up" tone="accent" /> : excluded ? <Pill label="Ignored" /> : undefined}
                    onPress={() => setOpen(open === e.id ? null : e.id)}
                    accessibilityHint="Shows event details and wake-up options"
                  />
                  {open === e.id ? <EventOptions event={e} travelMinutes={commitment?.travelMinutes ?? null} inPerson={commitment?.mode === 'in_person'} /> : null}
                </View>
              );
            })}
          </Card>
        )}
      </Section>
    </>
  );
}

/** Rise-only annotations; the calendar event itself is never modified. */
function EventOptions({ event, travelMinutes, inPerson }: { event: CalendarEvent; travelMinutes: number | null; inPerson: boolean }) {
  const routines = useRise((s) => s.routines);
  const annotation = useRise((s) => s.annotations[event.id]);
  const manual = useRise((s) => s.manualTravel.find((t) => t.eventId === event.id));
  const annotate = useRise((s) => s.annotateEvent);
  const setManualTravel = useRise((s) => s.setManualTravel);
  const categories = [...new Set(routines.flatMap((r) => r.categories ?? []))];
  const { colors } = useTheme();

  return (
    <View style={[styles.options, { backgroundColor: colors.surfaceMuted }]}>
      {event.location ? <Text variant="footnote" color="textSecondary">Location: {event.location}</Text> : null}
      <ToggleRow title="Affects my wake-up" value={annotation?.wakeRelevant !== false} onChange={(v) => annotate(event.id, { wakeRelevant: v })} />
      {categories.length > 0 ? (
        <View style={{ gap: space[1] }}>
          <Text variant="caption" color="textSecondary">ROUTINE CATEGORY</Text>
          <Segmented
            label="Routine category"
            options={[{ value: '', label: 'Auto' }, ...categories.map((c) => ({ value: c, label: c[0]!.toUpperCase() + c.slice(1) }))]}
            value={annotation?.category ?? ''}
            onChange={(v) => annotate(event.id, { category: v || null })}
          />
        </View>
      ) : null}
      {inPerson ? (
        <>
          <Stepper label="Travel time" hint={manual ? 'Your estimate' : 'Automatic'} value={manual?.minutes ?? travelMinutes ?? 0} onChange={(v) => setManualTravel(event.id, v)} max={240} />
          {manual ? <Button label="Use automatic travel time" variant="ghost" size="sm" fullWidth={false} onPress={() => setManualTravel(event.id, null)} /> : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { width: 52, paddingVertical: space[2], borderRadius: radius.md, borderWidth: 1, alignItems: 'center', gap: 2 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  options: { padding: space[3], gap: space[2], marginHorizontal: space[3], marginBottom: space[3], borderRadius: radius.md },
});
