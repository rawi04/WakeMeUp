import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import type { AlarmStatus } from '@rise/engine';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Text } from './Text';
import { Button } from './Button';
import { Card, type CardTone } from './Surface';
import { Sol } from '../Sol';

type PillTone = 'accent' | 'warning' | 'danger' | 'lavender' | 'peach' | 'neutral';

export function Pill({ label, tone = 'neutral', glyph }: { label: string; tone?: PillTone; glyph?: string }) {
  const { colors } = useTheme();
  const map = {
    accent: [colors.accentSoft, colors.accentInk],
    warning: [colors.warningSoft, colors.warning],
    danger: [colors.dangerSoft, colors.danger],
    lavender: [colors.lavenderSoft, colors.lavenderInk],
    peach: [colors.peachSoft, colors.peachInk],
    neutral: [colors.surfaceMuted, colors.textSecondary],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.pill, { backgroundColor: bg }]} accessible accessibilityLabel={label}>
      {glyph ? <Text variant="caption" style={{ color: fg }} importantForAccessibility="no">{glyph}</Text> : null}
      <Text variant="caption" style={{ color: fg }}>{label}</Text>
    </View>
  );
}

const STATUS: Record<AlarmStatus, { label: string; tone: PillTone; glyph: string }> = {
  scheduled: { label: 'Alarm set', tone: 'accent', glyph: '●' },
  active: { label: 'Ringing', tone: 'lavender', glyph: '◉' },
  disabled: { label: 'Off', tone: 'neutral', glyph: '○' },
  requires_permission: { label: 'Permission needed', tone: 'warning', glyph: '!' },
  requires_confirmation: { label: 'Needs confirmation', tone: 'warning', glyph: '?' },
  failed: { label: 'Not scheduled', tone: 'danger', glyph: '×' },
};

export function AlarmStatusPill({ status }: { status: AlarmStatus | 'none' }) {
  if (status === 'none') return <Pill label="No alarm" tone="neutral" glyph="○" />;
  const s = STATUS[status];
  return <Pill label={s.label} tone={s.tone} glyph={s.glyph} />;
}

export function EmptyState({ title, message, actionLabel, onAction }: { title: string; message: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <Card>
      <View style={styles.empty}>
        <Sol mood="sleeping" size={96} />
        <Text variant="headline" align="center">{title}</Text>
        <Text variant="callout" color="textSecondary" align="center">{message}</Text>
        {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} variant="secondary" size="sm" fullWidth={false} /> : null}
      </View>
    </Card>
  );
}

export function Banner({ tone = 'warning', title, message, actionLabel, onAction }: { tone?: CardTone; title: string; message?: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <Card tone={tone}>
      <View style={{ gap: space[1] }} accessibilityRole="alert">
        <Text variant="headline">{title}</Text>
        {message ? <Text variant="callout" color="textSecondary">{message}</Text> : null}
        {actionLabel && onAction ? (
          <View style={{ marginTop: space[2] }}>
            <Button label={actionLabel} onPress={onAction} variant="secondary" size="sm" fullWidth={false} />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

export function Skeleton({ width = '100%', height = 16, rounded = radius.sm }: { width?: DimensionValue; height?: number; rounded?: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!reduced) opacity.value = withRepeat(withTiming(0.5, { duration: 800 }), -1, true);
  }, [reduced, opacity]);
  const anim = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View importantForAccessibility="no" style={[{ width, height, borderRadius: rounded, backgroundColor: colors.surfaceMuted }, anim]} />;
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill, alignSelf: 'flex-start' },
  empty: { alignItems: 'center', gap: space[2], paddingVertical: space[6], paddingHorizontal: space[2] },
});
