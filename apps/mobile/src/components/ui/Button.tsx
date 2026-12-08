import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, size, space } from '@/theme/tokens';
import { Text } from './Text';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  fullWidth?: boolean;
}

export function Button({ label, onPress, variant = 'primary', size: sz = 'md', loading, disabled, accessibilityHint, fullWidth = true }: ButtonProps) {
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const bg = { primary: colors.inverse, secondary: colors.surface, ghost: 'transparent', danger: colors.dangerSoft }[variant];
  const fg = { primary: colors.onInverse, secondary: colors.text, ghost: colors.textSecondary, danger: colors.danger }[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        {
          height: sz === 'md' ? size.buttonMd : size.buttonSm,
          backgroundColor: bg,
          borderColor: variant === 'secondary' ? colors.borderStrong : 'transparent',
          opacity: inactive && !loading ? 0.4 : pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
          paddingHorizontal: sz === 'md' ? space[5] : space[4],
        },
      ]}
    >
      <View style={styles.inner}>
        {loading ? <ActivityIndicator color={fg} /> : <Text variant={sz === 'md' ? 'headline' : 'callout'} style={{ color: fg }}>{label}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radius.md, borderWidth: 1, justifyContent: 'center', minWidth: size.touchMin },
  inner: { alignItems: 'center', justifyContent: 'center' },
});
