/**
 * Mirrors /design/design-tokens.json. Screens must use these, never raw values.
 */
import type { TextStyle } from 'react-native';

export const palette = {
  /** "Linen": warm cream surfaces, espresso text, sage + lavender + a soft sunrise peach. */
  light: {
    bg: '#FBF7F1',
    surface: '#FFFDF9',
    surfaceMuted: '#F4EEE5',
    border: '#EEE6DB',
    borderStrong: '#E1D6C8',
    text: '#2E2924',
    textSecondary: '#6F675F',
    textTertiary: '#8E857B',
    accent: '#8FA68E',
    accentInk: '#4F6B53',
    accentSoft: '#E8EEE2',
    lavender: '#C5BEDF',
    lavenderInk: '#6B5FA3',
    lavenderSoft: '#F0ECF6',
    peach: '#F2C9A5',
    peachInk: '#9A5B2E',
    peachSoft: '#FBEBDD',
    danger: '#B24A3E',
    dangerSoft: '#F8E6E1',
    warning: '#8A6420',
    warningSoft: '#F7EDDC',
    inverse: '#2E2924',
    onInverse: '#FFFDF9',
    shadow: '#7A5A3C',
  },
  /** "Candlelight": warm charcoal, never blue-black, so night use stays soft on the eyes. */
  dark: {
    bg: '#1A1715',
    surface: '#24201D',
    surfaceMuted: '#2C2724',
    border: '#37312C',
    borderStrong: '#453E38',
    text: '#F3ECE4',
    textSecondary: '#B3A99E',
    textTertiary: '#8C8379',
    accent: '#A9BFA6',
    accentInk: '#B5CBB1',
    accentSoft: '#263026',
    lavender: '#BDB4E0',
    lavenderInk: '#C3BBE6',
    lavenderSoft: '#2C2838',
    peach: '#E9B48A',
    peachInk: '#F0C29C',
    peachSoft: '#3A2C22',
    danger: '#E38375',
    dangerSoft: '#3C2522',
    warning: '#E0B160',
    warningSoft: '#382D1C',
    inverse: '#F3ECE4',
    onInverse: '#1A1715',
    shadow: '#000000',
  },
} as const;

export type ColorName = keyof typeof palette.light;
export type Colors = Record<ColorName, string>;

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  /** Soft serif for times and titles: friendlier than a geometric sans. */
  serif: 'Fraunces_500Medium',
  serifBold: 'Fraunces_600SemiBold',
} as const;

export type TypeVariant = 'display' | 'title1' | 'title2' | 'headline' | 'body' | 'callout' | 'footnote' | 'caption' | 'section';

export const type: Record<TypeVariant, TextStyle> = {
  display: { fontFamily: fonts.serif, fontSize: 68, lineHeight: 76, letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  title1: { fontFamily: fonts.serif, fontSize: 30, lineHeight: 36, letterSpacing: -0.4 },
  title2: { fontFamily: fonts.serif, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  headline: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, letterSpacing: -0.1 },
  callout: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  footnote: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  /** Section headings: sentence case, calm, not shouty uppercase. */
  section: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20 },
};

export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 14: 56 } as const;
export const radius = { sm: 10, md: 16, lg: 22, xl: 30, pill: 999 } as const;
export const size = { touchMin: 44, rowMin: 52, buttonMd: 54, buttonSm: 40, gutter: 20 } as const;
export const motion = { fast: 120, base: 200, slow: 320 } as const;

/** Soft, warm, low elevation. Light mode only: in the dark, surfaces separate by tone. */
export function softShadow(colors: { shadow: string }, scheme: 'light' | 'dark', level: 1 | 2 = 1) {
  if (scheme === 'dark') return {};
  return {
    shadowColor: colors.shadow,
    shadowOpacity: level === 1 ? 0.07 : 0.11,
    shadowRadius: level === 1 ? 14 : 24,
    shadowOffset: { width: 0, height: level === 1 ? 4 : 10 },
    elevation: level === 1 ? 2 : 5,
  } as const;
}
