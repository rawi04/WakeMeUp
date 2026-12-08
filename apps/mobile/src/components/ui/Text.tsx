import { Text as RNText, type TextProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { type as typeScale, type ColorName, type TypeVariant } from '@/theme/tokens';

export interface RiseTextProps extends TextProps {
  variant?: TypeVariant;
  color?: ColorName;
  align?: 'left' | 'center' | 'right';
}

export function Text({ variant = 'body', color = 'text', align, style, ...rest }: RiseTextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={variant === 'display' ? 1.6 : 2}
      {...rest}
      style={[typeScale[variant], { color: colors[color] }, align ? { textAlign: align } : null, style]}
    />
  );
}
