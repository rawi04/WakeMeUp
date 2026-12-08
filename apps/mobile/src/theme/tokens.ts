/**
 * Mirrors /design/design-tokens.json. Screens must use these, never raw values.
 */
import type { TextStyle } from 'react-native';

export const palette = {
  light: {
    bg: '#F8F8F6',
    surface: '#FFFFFF',
    surfaceMuted: '#F0F1F0',
    border: '#E4E6E3',
    borderStrong: '#D5D8D4',
    text: '#202321',
    textSecondary: '#6E736F',
    textTertiary: '#858A87',
    accent: '#91A995',
    accentInk: '#55705A',
    accentSoft: '#E7EDE8',
    lavender: '#C5BEDF',
    lavenderInk: '#6B5FA3',
    lavenderSoft: '#EEEBF6',
    danger: '#B4483F',
    dangerSoft: '#F6E5E3',
    warning: '#8A6420',
    warningSoft: '#F5ECDB',
    inverse: '#202321',
    onInverse: '#FFFFFF',
  },
  dark: {
    bg: '#171A19',
    surface: '#1F2321',
    surfaceMuted: '#262A28',
    border: '#2E3330',
    borderStrong: '#3A403C',
    text: '#ECEEEC',
    textSecondary: '#9BA19D',
    textTertiary: '#7C827E',
    accent: '#A3BAA7',
    accentInk: '#A3BAA7',
    accentSoft: '#243028',
    lavender: '#B6AEDB',
    lavenderInk: '#B6AEDB',
    lavenderSoft: '#2A2738',
    danger: '#E07A70',
    dangerSoft: '#3A2422',
    warning: '#D9A94F',
    warningSoft: '#352C1C',
    inverse: '#ECEEEC',
    onInverse: '#171A19',
  },
} as const;

export type ColorName = keyof typeof palette.light;
export type Colors = Record<ColorName, string>;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
} as const;

export type TypeVariant = 'display' | 'title1' | 'title2' | 'headline' | 'body' | 'callout' | 'footnote' | 'caption';

export const type: Record<TypeVariant, TextStyle> = {
  display: { fontFamily: fonts.semibold, fontSize: 64, lineHeight: 68, letterSpacing: -2, fontVariant: ['tabular-nums'] },
  title1: { fontFamily: fonts.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  title2: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  headline: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, letterSpacing: -0.1 },
  callout: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  footnote: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
};

export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 14: 56 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;
export const size = { touchMin: 44, rowMin: 52, buttonMd: 50, buttonSm: 38, gutter: 20 } as const;
export const motion = { fast: 120, base: 200, slow: 320 } as const;
