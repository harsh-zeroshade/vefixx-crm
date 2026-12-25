import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone?: 'primary' | 'success' | 'warning' | 'accent' | 'info';
  right?: React.ReactNode;
}

/** Consistent page header used on every mobile screen. */
export default function ScreenHeader({ title, subtitle, icon, tone = 'primary', right }: ScreenHeaderProps) {
  const { colors, font, radius } = useTheme();
  const accent = {
    primary: { fg: colors.primary, soft: colors.primarySoft },
    success: { fg: colors.success, soft: colors.successSoft },
    warning: { fg: colors.warning, soft: colors.warningSoft },
    accent: { fg: colors.accent, soft: colors.accentSoft },
    info: { fg: colors.info, soft: colors.infoSoft },
  }[tone];

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 }}>
      <View
        style={{
          width: 46,
          height: 46,
          borderRadius: radius.lg,
          backgroundColor: accent.soft,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1,
          borderColor: accent.fg + '35',
        }}
      >
        <Ionicons name={icon} size={22} color={accent.fg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: font.xxl, fontWeight: '800', color: colors.text, letterSpacing: -0.4 }}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontSize: font.sm, color: colors.textMuted, marginTop: 1 }} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}
