import { Platform, StyleSheet, useColorScheme } from 'react-native';
import { useMemo } from 'react';

export const NATIVE_DRIVER = Platform.OS !== 'web';

export type ThemeMode = 'light' | 'dark';

export interface Theme {
  mode: ThemeMode;
  colors: {
    background: string;
    surface: string;
    surfaceAlt: string;
    surfaceElevated: string;
    border: string;
    borderSubtle: string;
    text: string;
    textMuted: string;
    textFaint: string;
    primary: string;
    primaryDark: string;
    primarySoft: string;
    onPrimary: string;
    accent: string;
    accentSoft: string;
    success: string;
    successSoft: string;
    successText: string;
    danger: string;
    dangerSoft: string;
    dangerText: string;
    warning: string;
    warningSoft: string;
    warningText: string;
    info: string;
    infoSoft: string;
    overlay: string;
    tabBar: string;
    tabBarBorder: string;
    cardGradientStart: string;
    cardGradientEnd: string;
    shimmer: string;
  };
  radius: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
    pill: number;
  };
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
  };
  font: {
    xs: number;
    sm: number;
    base: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
    xxxl: number;
    display: number;
  };
  shadow: {
    card: object;
    floating: object;
    glow: object;
  };
}

const lightColors: Theme['colors'] = {
  background: '#F0F4F8',
  surface: '#FFFFFF',
  surfaceAlt: '#F7F9FC',
  surfaceElevated: '#FFFFFF',
  border: '#E2E8F0',
  borderSubtle: '#EDF2F7',
  text: '#0A1628',
  textMuted: '#4A5568',
  textFaint: '#8898AA',
  primary: '#1A56DB',
  primaryDark: '#1241B0',
  primarySoft: '#EBF4FF',
  onPrimary: '#FFFFFF',
  accent: '#6C47FF',
  accentSoft: '#EEE9FF',
  success: '#0D9B52',
  successSoft: '#D4EDDA',
  successText: '#064E28',
  danger: '#D63B3B',
  dangerSoft: '#FFE5E5',
  dangerText: '#7A1A1A',
  warning: '#C87B0A',
  warningSoft: '#FFF3CD',
  warningText: '#7A4A00',
  info: '#1A7FDB',
  infoSoft: '#E0F0FF',
  overlay: 'rgba(10,22,40,0.65)',
  tabBar: '#FFFFFF',
  tabBarBorder: '#E2E8F0',
  cardGradientStart: '#1A56DB',
  cardGradientEnd: '#6C47FF',
  shimmer: '#E8EDF2',
};

// Vefixx reference design palette (#070b14 dark blue, #4388ff blue, #2fd97f green).
const darkColors: Theme['colors'] = {
  background: '#070B14',
  surface: '#0D1729',
  surfaceAlt: '#0A1220',
  surfaceElevated: '#12203A',
  border: 'rgba(132,163,211,0.14)',
  borderSubtle: 'rgba(132,163,211,0.08)',
  text: '#F4F7FC',
  textMuted: '#8DA0BD',
  textFaint: '#5F7491',
  primary: '#4388FF',
  primaryDark: '#2E6EE8',
  primarySoft: 'rgba(67,136,255,0.12)',
  onPrimary: '#FFFFFF',
  accent: '#7DB0FF',
  accentSoft: 'rgba(67,136,255,0.14)',
  success: '#2FD97F',
  successSoft: 'rgba(47,217,127,0.12)',
  successText: '#86EFAC',
  danger: '#FB7185',
  dangerSoft: 'rgba(251,113,133,0.12)',
  dangerText: '#FECDD3',
  warning: '#F4B84A',
  warningSoft: 'rgba(244,184,74,0.12)',
  warningText: '#FDE68A',
  info: '#7DB0FF',
  infoSoft: 'rgba(67,136,255,0.12)',
  overlay: 'rgba(2,5,11,0.78)',
  tabBar: 'rgba(7,11,20,0.96)',
  tabBarBorder: 'rgba(132,163,211,0.14)',
  cardGradientStart: '#12203A',
  cardGradientEnd: '#0D1729',
  shimmer: '#16243A',
};

export const MONO_FONT = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' });

const radius: Theme['radius'] = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  xxl: 26,
  pill: 999,
};

const spacing: Theme['spacing'] = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

const font: Theme['font'] = {
  xs: 10,
  sm: 12,
  base: 14,
  md: 15,
  lg: 17,
  xl: 20,
  xxl: 24,
  xxxl: 30,
  display: 38,
};

function makeShadow(mode: ThemeMode): Theme['shadow'] {
  const isDark = mode === 'dark';
  return {
    card: isDark
      ? { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.5, shadowRadius: 8, elevation: 4 }
      : { shadowColor: '#1A2D4A', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3 },
    floating: isDark
      ? { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.7, shadowRadius: 20, elevation: 12 }
      : { shadowColor: '#1A2D4A', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.14, shadowRadius: 18, elevation: 10 },
    glow: isDark
      ? { shadowColor: '#3B82F6', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 8 }
      : { shadowColor: '#1A56DB', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0.25, shadowRadius: 12, elevation: 5 },
  };
}

function buildTheme(mode: ThemeMode): Theme {
  const colors = mode === 'dark' ? darkColors : lightColors;
  return {
    mode,
    colors,
    radius,
    spacing,
    font,
    shadow: makeShadow(mode),
  };
}

const THEMES: Record<ThemeMode, Theme> = {
  light: buildTheme('light'),
  dark: buildTheme('dark'),
};

export function useTheme(): Theme {
  const scheme = useColorScheme();
  return THEMES[scheme === 'dark' ? 'dark' : 'dark']; // Force dark for professional look
}

export function useStyles<T extends StyleSheet.NamedStyles<T>>(
  factory: (theme: Theme) => T
): T {
  const theme = useTheme();
  return useMemo(() => StyleSheet.create(factory(theme)), [theme]);
}

export const CONTENT_MAX_WIDTH = 560;
