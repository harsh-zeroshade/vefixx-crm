import React from 'react';
import { View, type ViewStyle } from 'react-native';
import { useTheme } from '../theme';

type Tone = 'default' | 'alt' | 'elevated' | 'primary' | 'success' | 'danger' | 'warning';

interface CardProps {
  children: React.ReactNode;
  padded?: boolean;
  tone?: Tone;
  style?: ViewStyle;
  noBorder?: boolean;
}

export default function Card({ children, padded = true, tone = 'default', style, noBorder = false }: CardProps) {
  const { colors, radius, shadow } = useTheme();

  const bgMap: Record<Tone, string> = {
    default: colors.surface,
    alt: colors.surfaceAlt,
    elevated: colors.surfaceElevated,
    primary: colors.primarySoft,
    success: colors.successSoft,
    danger: colors.dangerSoft,
    warning: colors.warningSoft,
  };

  const borderMap: Record<Tone, string> = {
    default: colors.border,
    alt: colors.borderSubtle,
    elevated: colors.border,
    primary: colors.primary + '33',
    success: colors.success + '40',
    danger: colors.danger + '40',
    warning: colors.warning + '40',
  };

  return (
    <View
      style={[
        {
          backgroundColor: bgMap[tone],
          borderRadius: radius.xl,
          borderWidth: noBorder ? 0 : 1,
          borderColor: borderMap[tone],
          padding: padded ? 16 : 0,
          overflow: 'hidden',
        },
        shadow.card,
        style,
      ]}
    >
      {children}
    </View>
  );
}
