import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { moveStep, routineMinutes, type Routine } from '@rise/engine';
import { Button, Card, Divider, EmptyState, Screen, Section, Stepper, Text, ToggleRow } from '@/components/ui';
import { useRise } from '@/state/store';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, type as typeScale } from '@/theme/tokens';
import { formatDuration } from '@/lib/format';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function validate(r: Routine): string | null {
  if (!r.name.trim()) return 'Give the routine a name.';
  if (r.steps.length === 0) return 'Add at least one step.';
  if (r.steps.some((s) => !s.name.trim())) return 'Every step needs a name.';
  return null;
}

export default function RoutineEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const existing = useRise((s) => s.routines.find((r) => r.id === id));
  const upsert = useRise((s) => s.upsertRoutine);
  const remove = useRise((s) => s.deleteRoutine);
  const isNew = id === 'new';
  const navigation = useNavigation();
  const { colors } = useTheme();

  const initial = useMemo<Routine>(() => existing ?? { id: Crypto.randomUUID(), name: '', steps: [{ id: Crypto.randomUUID(), name: 'Get dressed', minutes: 10 }], categories: [], weekdays: [] }, [existing]);
  const [draft, setDraft] = useState<Routine>(initial);
  const [categoryText, setCategoryText] = useState((initial.categories ?? []).join(', '));
  const [error, setError] = useState<string | null>(null);

  if (!isNew && !existing) {
    return (
      <Screen edges={[]}>
        <EmptyState title="Routine not found" message="It may have been deleted." actionLabel="Back to routines" onAction={() => router.back()} />
      </Screen>
    );
  }

  const inputStyle = [styles.input, typeScale.body, { color: colors.text, borderColor: colors.borderStrong, backgroundColor: colors.surface }];
  const setStep = (index: number, patch: Partial<Routine['steps'][number]>) => setDraft((d) => ({ ...d, steps: d.steps.map((s, i) => (i === index ? { ...s, ...patch } : s)) }));

  const save = () => {
    const categories = categoryText.split(',').map((c) => c.trim().toLowerCase()).filter(Boolean);
    const routine = { ...draft, name: draft.name.trim(), categories, steps: draft.steps.map((s) => ({ ...s, name: s.name.trim() })) };
    const problem = validate(routine);
    if (problem) {
      setError(problem);
      return;
    }
    upsert(routine);
    navigation.goBack();
  };

  const confirmDelete = () =>
    Alert.alert('Delete routine?', `“${draft.name || 'This routine'}” will be removed. Events that used it will fall back to your other routines or default preparation time.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete routine',
        style: 'destructive',
        onPress: () => {
          remove(draft.id);
          navigation.goBack();
        },
      },
    ]);

  return (
    <Screen
      edges={['bottom']}
      footer={
        <>
          {error ? <Text variant="callout" style={{ color: colors.danger }} accessibilityRole="alert">{error}</Text> : null}
          <Button label="Save routine" onPress={save} />
          <Button label="Discard changes" variant="ghost" onPress={() => navigation.goBack()} />
        </>
      }
    >
      <View style={{ gap: space[2], paddingTop: space[4] }}>
        <Text variant="caption" color="textSecondary">NAME</Text>
        <TextInput value={draft.name} onChangeText={(name) => setDraft((d) => ({ ...d, name }))} placeholder="e.g. University" placeholderTextColor={colors.textTertiary} accessibilityLabel="Routine name" style={inputStyle} />
        <Text variant="title2">{formatDuration(routineMinutes(draft))} total</Text>
      </View>

      <Section title="Steps">
        <Card padded={false}>
          {draft.steps.map((s, i) => (
            <View key={s.id}>
              {i > 0 ? <Divider inset={space[4]} /> : null}
              <View style={styles.step}>
                <View style={styles.stepHead}>
                  <TextInput value={s.name} onChangeText={(name) => setStep(i, { name })} accessibilityLabel={`Step ${i + 1} name`} placeholder="Step name" placeholderTextColor={colors.textTertiary} style={[inputStyle, { flex: 1 }]} />
                  <IconButton label="↑" a11y={`Move ${s.name || 'step'} up`} disabled={i === 0} onPress={() => setDraft((d) => moveStep(d, i, i - 1))} />
                  <IconButton label="↓" a11y={`Move ${s.name || 'step'} down`} disabled={i === draft.steps.length - 1} onPress={() => setDraft((d) => moveStep(d, i, i + 1))} />
                  <IconButton label="×" a11y={`Remove ${s.name || 'step'}`} onPress={() => setDraft((d) => ({ ...d, steps: d.steps.filter((_, j) => j !== i) }))} />
                </View>
                <Stepper label="Duration" value={s.minutes} onChange={(minutes) => setStep(i, { minutes })} min={1} max={120} step={5} />
              </View>
            </View>
          ))}
        </Card>
        <Button label="Add step" variant="secondary" size="sm" onPress={() => setDraft((d) => ({ ...d, steps: [...d.steps, { id: Crypto.randomUUID(), name: '', minutes: 5 }] }))} />
      </Section>

      <Section title="When to use it">
        <Card>
          <View style={{ gap: space[2] }}>
            <Text variant="headline">Event categories</Text>
            <Text variant="footnote" color="textSecondary">Comma-separated, e.g. “university, lab”. Tag events with a category in the Calendar tab.</Text>
            <TextInput value={categoryText} onChangeText={setCategoryText} autoCapitalize="none" placeholder="university" placeholderTextColor={colors.textTertiary} accessibilityLabel="Event categories" style={inputStyle} />
          </View>
        </Card>
        <Card>
          <View style={{ gap: space[2] }}>
            <Text variant="headline">Days</Text>
            <View style={styles.days} accessibilityRole="none">
              {WEEKDAYS.map((label, d) => {
                const on = draft.weekdays?.includes(d) ?? false;
                return (
                  <Pressable
                    key={d}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={WEEKDAY_NAMES[d]}
                    onPress={() => setDraft((x) => ({ ...x, weekdays: on ? (x.weekdays ?? []).filter((w) => w !== d) : [...(x.weekdays ?? []), d].sort() }))}
                    style={[styles.day, { backgroundColor: on ? colors.inverse : colors.surfaceMuted }]}
                  >
                    <Text variant="headline" style={{ color: on ? colors.onInverse : colors.textSecondary }}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </Card>
        <Card padded={false}>
          <ToggleRow title="Default routine" subtitle="Used when no category or day matches" value={!!draft.isDefault} onChange={(v) => setDraft((d) => ({ ...d, isDefault: v }))} />
        </Card>
      </Section>

      {!isNew ? <Button label="Delete routine" variant="danger" onPress={confirmDelete} /> : null}
    </Screen>
  );
}

function IconButton({ label, a11y, onPress, disabled }: { label: string; a11y: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.iconBtn, { backgroundColor: pressed ? colors.borderStrong : colors.surfaceMuted, opacity: disabled ? 0.3 : 1 }]}>
      <Text variant="headline" importantForAccessibility="no">{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], paddingVertical: space[2], minHeight: 44 },
  step: { paddingTop: space[3] },
  stepHead: { flexDirection: 'row', gap: space[2], paddingHorizontal: space[4], alignItems: 'center' },
  iconBtn: { width: 36, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
