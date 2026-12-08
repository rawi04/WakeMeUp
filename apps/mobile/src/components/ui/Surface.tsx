import type { ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, size, space } from '@/theme/tokens';
import { Text } from './Text';

export function Screen({
  children,
  title,
  subtitle,
  scroll = true,
  refreshing,
  onRefresh,
  edges = ['top'],
  footer,
}: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: ('top' | 'bottom')[];
  footer?: ReactNode;
}) {
  const { colors } = useTheme();
  const header = title ? (
    <View style={styles.header}>
      <Text variant="title1" accessibilityRole="header">{title}</Text>
      {subtitle ? <Text variant="callout" color="textSecondary">{subtitle}</Text> : null}
    </View>
  ) : null;
  return (
    <SafeAreaView edges={edges} style={{ flex: 1, backgroundColor: colors.bg }}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.textSecondary} /> : undefined}
        >
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }]}>
          {header}
          {children}
        </View>
      )}
      {footer ? <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.bg }]}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export type CardTone = 'default' | 'accent' | 'lavender' | 'warning' | 'danger';

export function Card({
  children,
  tone = 'default',
  onPress,
  padded = true,
  style,
  accessibilityLabel,
  accessibilityHint,
}: {
  children: ReactNode;
  tone?: CardTone;
  onPress?: () => void;
  padded?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const { colors } = useTheme();
  const bg = { default: colors.surface, accent: colors.accentSoft, lavender: colors.lavenderSoft, warning: colors.warningSoft, danger: colors.dangerSoft }[tone];
  const base: ViewStyle = {
    backgroundColor: bg,
    borderColor: tone === 'default' ? colors.border : 'transparent',
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: padded ? space[4] : 0,
    borderCurve: 'continuous',
    overflow: 'hidden',
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [base, { opacity: pressed ? 0.9 : 1 }, style]}
    >
      {children}
    </Pressable>
  );
}

export function Section({ title, action, children }: { title?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.section}>
      {title ? (
        <View style={styles.sectionHeader}>
          <Text variant="caption" color="textSecondary" accessibilityRole="header">{title.toUpperCase()}</Text>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: inset }} />;
}

export function Gap({ size: s = 4 }: { size?: keyof typeof space }) {
  return <View style={{ height: space[s] }} />;
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: size.gutter, paddingBottom: space[14], gap: space[6] },
  header: { paddingTop: space[4], gap: space[1] },
  footer: { paddingHorizontal: size.gutter, paddingTop: space[3], paddingBottom: space[6], borderTopWidth: StyleSheet.hairlineWidth, gap: space[2] },
  section: { gap: space[2] },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: space[1] },
});
