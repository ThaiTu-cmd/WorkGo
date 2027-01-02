import { Appearance, ColorSchemeName, StyleSheet } from 'react-native';

import { useResolvedScheme } from '@/settings/preferences';

export type ThemeColors = {
  // Brand scale (synced with website-frontend globals.css renovation tokens)
  brand900: string;
  brand800: string;
  brand700: string;
  brand600: string;
  brand500: string;
  brand400: string;

  primary: string;
  primaryDark: string;
  primaryLight: string;
  primaryHover: string;
  primaryActive: string;
  primaryInk: string;

  ink: string;
  inkHover: string;
  inkSoft: string;
  onInk: string;
  overlay: string;

  success: string;
  successBg: string;
  danger: string;
  dangerHover: string;
  dangerBg: string;
  warning: string;
  warningBg: string;
  info: string;
  infoBg: string;
  star: string;

  execDigitalBg: string;
  execDigitalFg: string;
  execOnsiteBg: string;
  execOnsiteFg: string;

  tintSand: string;
  tintBlue: string;
  tintRose: string;
  tintSage: string;
  tintGreen: string;

  text: string;
  textSecondary: string;
  muted: string;
  border: string;
  borderSubtle: string;
  borderStrong: string;
  bg: string;
  surfaceSubtle: string;
  card: string;
  white: string;

  darkBg: string;
  darkCard: string;
  darkText: string;
  darkBorder: string;
  darkMuted: string;
};

export const lightColors: ThemeColors = {
  brand900: '#0a3a24',
  brand800: '#0f5c38',
  brand700: '#136b42',
  brand600: '#17804f',
  brand500: '#22a065',
  brand400: '#6cc79a',

  primary: '#17804f',
  primaryDark: '#136b42',
  primaryLight: '#e4f3ea',
  primaryHover: '#136b42',
  primaryActive: '#0f5c38',
  primaryInk: '#ffffff',

  ink: '#1f2328',
  inkHover: '#3a4048',
  inkSoft: '#5f6670',
  onInk: '#ffffff',
  overlay: 'rgba(17, 24, 20, 0.48)',

  success: '#15803d',
  successBg: '#dcfce7',
  danger: '#dc2626',
  dangerHover: '#b91c1c',
  dangerBg: '#fee2e2',
  warning: '#b45309',
  warningBg: '#fef3c7',
  info: '#0f766e',
  infoBg: '#ccfbf1',
  star: '#f5a623',

  execDigitalBg: '#e0f2fe',
  execDigitalFg: '#0369a1',
  execOnsiteBg: '#fef3c7',
  execOnsiteFg: '#b45309',

  tintSand: '#f3ebd7',
  tintBlue: '#e4ebf3',
  tintRose: '#f5e9e4',
  tintSage: '#e6ebe2',
  tintGreen: '#edf3ec',

  text: '#1f2328',
  textSecondary: '#4b525a',
  muted: '#6a7178',
  border: '#e3e6e9',
  borderSubtle: '#eef0f2',
  borderStrong: '#c9ced3',
  bg: '#f7f8f9',
  surfaceSubtle: '#f1f3f5',
  card: '#ffffff',
  white: '#ffffff',

  darkBg: '#111613',
  darkCard: '#19201c',
  darkText: '#eef2ef',
  darkBorder: '#2a352f',
  darkMuted: '#98a69e',
};

export const darkColors: ThemeColors = {
  ...lightColors,
  primary: '#22a065',
  primaryDark: '#6cc79a',
  primaryLight: '#133224',
  primaryHover: '#1d8b57',
  primaryActive: '#17804f',
  primaryInk: '#ffffff',

  ink: '#eef2ef',
  inkHover: '#d5ddd8',
  inkSoft: '#b2beb7',
  onInk: '#111613',
  overlay: 'rgba(0, 0, 0, 0.62)',

  success: '#4ade80',
  successBg: '#143823',
  warning: '#fbbf24',
  warningBg: '#3d2e0f',
  danger: '#f87171',
  dangerHover: '#ef4444',
  dangerBg: '#3d1416',
  info: '#2dd4bf',
  infoBg: '#123331',
  star: '#fbbf24',

  execDigitalBg: '#0f2c3f',
  execDigitalFg: '#7dd3fc',
  execOnsiteBg: '#3b280b',
  execOnsiteFg: '#fcd34d',

  tintSand: '#2f291e',
  tintBlue: '#1f2933',
  tintRose: '#312320',
  tintSage: '#1f2a22',
  tintGreen: '#1a2d22',

  text: '#eef2ef',
  textSecondary: '#c4cfc8',
  muted: '#98a69e',
  border: '#2a352f',
  borderSubtle: '#222c27',
  borderStrong: '#3b4a42',
  bg: '#111613',
  surfaceSubtle: '#1d2621',
  card: '#19201c',
};

export const colors = new Proxy({} as ThemeColors, {
  get(_target, prop: string | symbol) {
    const scheme = Appearance.getColorScheme();
    return getColors(scheme)[prop as keyof ThemeColors];
  },
});

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };
export const radius = { sm: 6, md: 10, lg: 16, modal: 20, pill: 999 };
export const font = { small: 12, body: 15, title: 18, hero: 24 };

export const fonts = {
  regular: 'BeVietnamPro-Regular',
  medium: 'BeVietnamPro-Medium',
  semibold: 'BeVietnamPro-SemiBold',
  bold: 'BeVietnamPro-Bold',
  extrabold: 'BeVietnamPro-ExtraBold',
  display: 'Newsreader-SemiBold',
} as const;

export const shadow = {
  sm: {
    shadowColor: '#111814',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  md: {
    shadowColor: '#111814',
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
} as const;

export function getColors(scheme: ColorSchemeName | null | undefined): ThemeColors {
  return scheme === 'dark' ? darkColors : lightColors;
}

export function useColors(): ThemeColors {
  return getColors(useResolvedScheme());
}

// Builds a style hook from a factory of the theme colours. The sheet is made
// once per scheme and the hook re-renders its component when Android switches
// between light and dark, so screens recolour without restarting the app.
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(factory: (colors: ThemeColors) => T) {
  const sheets: { light?: T; dark?: T } = {};
  return function useStyles(): T {
    const scheme = useResolvedScheme();
    return (sheets[scheme] ??= StyleSheet.create(factory(getColors(scheme))));
  };
}
