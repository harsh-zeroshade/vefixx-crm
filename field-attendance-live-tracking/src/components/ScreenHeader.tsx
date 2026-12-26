import React from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../theme';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  icon?: string;
  tone?: 'primary' | 'success' | 'warning' | 'accent' | 'info';
  right?: React.ReactNode;
}

/** Consistent page header used on every mobile screen. */
export default function ScreenHeader({ title, subtitle, right }: ScreenHeaderProps) {
  const { colors } = useTheme();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, letterSpacing: -0.7 }}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}
