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

const darkColors: Theme['colors'] = {
  background: '#060D1A',
  surface: '#0D1626',
  surfaceAlt: '#111E32',
  surfaceElevated: '#162540',
  border: '#1E2D45',
  borderSubtle: '#172238',
  text: '#F0F5FF',
  textMuted: '#8AA3C0',
  textFaint: '#546A85',
  primary: '#3B82F6',
  primaryDark: '#2563EB',
  primarySoft: '#0F2346',
  onPrimary: '#FFFFFF',
  accent: '#8B5CF6',
  accentSoft: '#1E1040',
  success: '#22C55E',
  successSoft: '#0A2318',
  successText: '#86EFAC',
  danger: '#F87171',
  dangerSoft: '#2D0A0A',
  dangerText: '#FCA5A5',
  warning: '#FBBF24',
  warningSoft: '#2D1A00',
  warningText: '#FDE68A',
  info: '#38BDF8',
  infoSoft: '#051525',
  overlay: 'rgba(2,6,20,0.82)',
  tabBar: '#080F1E',
  tabBarBorder: '#1A2740',
  cardGradientStart: '#1E3A6E',
  cardGradientEnd: '#2D1B69',
  shimmer: '#16243A',
};

const radius: Theme['radius'] = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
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
