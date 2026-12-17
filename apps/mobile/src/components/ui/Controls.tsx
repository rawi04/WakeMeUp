import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { formatDuration } from '@rise/engine';
import { useTheme } from '@/theme/ThemeProvider';
import { fonts, radius, size, space } from '@/theme/tokens';
import { Text } from './Text';

const tick = () => void Haptics.selectionAsync().catch(() => undefined);

export function ListRow({
  title,
  subtitle,
  value,
  leading,
  trailing,
  onPress,
  chevron,
  destructive,
  accessibilityHint,
}: {
  title: string;
  subtitle?: string | null;
  value?: string | null;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  accessibilityHint?: string;
}) {
  const { colors } = useTheme();
  const body = (
    <>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <View style={styles.rowText}>
        <Text variant="headline" style={destructive ? { color: colors.danger } : undefined} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? <Text variant="footnote" color="textSecondary" numberOfLines={3}>{subtitle}</Text> : null}
      </View>
      {value ? <Text variant="callout" color="textSecondary" style={styles.value}>{value}</Text> : null}
      {trailing}
      {chevron ? <Text variant="title2" color="textTertiary" importantForAccessibility="no">›</Text> : null}
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.row} accessible={!trailing} accessibilityLabel={[title, subtitle, value].filter(Boolean).join(', ')}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, value].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceMuted : 'transparent' }]}
    >
      {body}
    </Pressable>
  );
}

export function ToggleRow({ title, subtitle, value, onChange, disabled }: { title: string; subtitle?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      trailing={
        <Switch
          accessibilityLabel={title}
          value={value}
          disabled={disabled}
          onValueChange={(v) => {
            tick();
            onChange(v);
          }}
          trackColor={{ true: colors.accent, false: colors.borderStrong }}
          thumbColor={Platform.OS === 'android' ? colors.surface : undefined}
        />
      }
    />
  );
}

export function Stepper({
  label,
  value,
  onChange,
  min = 0,
  max = 240,
  step = 5,
  format = formatDuration,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => string;
  hint?: string;
}) {
  const { colors } = useTheme();
  const set = (v: number) => {
    const next = Math.max(min, Math.min(max, v));
    if (next !== value) {
      tick();
      onChange(next);
    }
  };
  const btn = (sym: string, delta: number, a11y: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${a11y} ${label}`}
      onPress={() => set(value + delta)}
      disabled={delta < 0 ? value <= min : value >= max}
      hitSlop={6}
      style={({ pressed }) => [styles.stepBtn, { backgroundColor: pressed ? colors.borderStrong : colors.surfaceMuted, opacity: (delta < 0 ? value <= min : value >= max) ? 0.35 : 1 }]}
    >
      <Text variant="title2" importantForAccessibility="no">{sym}</Text>
    </Pressable>
  );
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format(value) }}
      accessibilityHint={hint}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
    >
      <View style={styles.rowText}>
        <Text variant="headline">{label}</Text>
        {hint ? <Text variant="footnote" color="textSecondary">{hint}</Text> : null}
      </View>
      <View style={styles.stepper}>
        {btn('−', -step, 'Decrease')}
        <Text variant="callout" style={styles.stepValue}>{format(value)}</Text>
        {btn('+', step, 'Increase')}
      </View>
    </View>
  );
}

function toDate(hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h ?? 0, m ?? 0, 0, 0);
  return d;
}
const pad = (n: number) => String(n).padStart(2, '0');

/** HH:mm picker. Android shows a modal dialog; iOS an inline compact picker. */
export function TimeField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const [open, setOpen] = useState(false);
  const { scheme } = useTheme();
  const picker = (
    <DateTimePicker
      value={toDate(value)}
      mode="time"
      display={Platform.OS === 'ios' ? 'compact' : 'default'}
      themeVariant={scheme}
      accessibilityLabel={label}
      onChange={(event, date) => {
        setOpen(false);
        if (event.type === 'set' && date) onChange(`${pad(date.getHours())}:${pad(date.getMinutes())}`);
      }}
    />
  );
  if (Platform.OS === 'ios') {
    return <ListRow title={label} subtitle={hint} trailing={picker} />;
  }
  return (
    <>
      <ListRow title={label} subtitle={hint} value={value} onPress={() => setOpen(true)} accessibilityHint="Opens a time picker" />
      {open ? picker : null}
    </>
  );
}

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.segmented, { backgroundColor: colors.surfaceMuted }]}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={o.label}
            onPress={() => {
              tick();
              onChange(o.value);
            }}
            style={[styles.segment, selected && { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Text variant="footnote" color={selected ? 'text' : 'textSecondary'} style={selected ? { fontFamily: fonts.semibold } : undefined}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: size.rowMin, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3], paddingHorizontal: space[4] },
  rowText: { flex: 1, gap: 2 },
  leading: { width: 28, alignItems: 'center' },
  value: { maxWidth: '45%', textAlign: 'right' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  stepBtn: { width: size.touchMin, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 76, textAlign: 'center', fontVariant: ['tabular-nums'] },
  segmented: { flexDirection: 'row', borderRadius: radius.md, padding: 3, gap: 3 },
  segment: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm + 1, borderWidth: 1, borderColor: 'transparent' },
});
