import React from 'react';
import { Text, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';

type Tone = 'default' | 'primary' | 'success' | 'danger' | 'warning' | 'info';

interface StatTileProps {
  label: string;
  value: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: Tone;
  hint?: string;
  flex?: number;
  style?: ViewStyle;
}

export default function StatTile({ label, value, icon, tone = 'default', hint, flex, style }: StatTileProps) {
  const { colors, radius, font } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 360;

  const toneColors = {
    default: { icon: colors.textMuted, iconBg: colors.surfaceElevated, value: colors.text },
    primary: { icon: colors.primary, iconBg: colors.primarySoft, value: colors.primary },
    success: { icon: colors.success, iconBg: colors.successSoft, value: colors.success },
    danger: { icon: colors.danger, iconBg: colors.dangerSoft, value: colors.danger },
    warning: { icon: colors.warning, iconBg: colors.warningSoft, value: colors.warning },
    info: { icon: colors.info, iconBg: colors.infoSoft, value: colors.info },
  }[tone];

  return (
    <View
      style={[
        {
          backgroundColor: colors.surfaceAlt,
          borderRadius: radius.lg,
          paddingVertical: 10,
          paddingHorizontal: 8,
          borderWidth: 1,
          borderColor: colors.border,
          gap: 6,
          flex: flex ?? undefined,
          minWidth: 0,
        },
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {icon && (
          <View
            style={{
              width: 20,
              height: 20,
              borderRadius: radius.xs + 1,
              backgroundColor: toneColors.iconBg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={icon} size={12} color={toneColors.icon} />
          </View>
        )}
        <Text
          style={{
            flex: 1,
            fontSize: compact ? 9 : font.xs,
            fontWeight: '700',
            color: colors.textFaint,
            letterSpacing: compact ? 0.2 : 0.4,
            textTransform: 'uppercase',
          }}
          numberOfLines={1}
        >
          {label}
        </Text>
      </View>
      <Text
        style={{
          fontSize: compact ? font.base : font.lg,
          fontWeight: '700',
          color: toneColors.value,
          fontVariant: ['tabular-nums'],
        }}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {value}
      </Text>
      {hint ? (
        <Text style={{ fontSize: font.xs, color: colors.textFaint }} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

interface InfoRowProps {
  label: string;
  value: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: Tone;
}

export function InfoRow({ label, value, icon, tone = 'default' }: InfoRowProps) {
  const { colors, font } = useTheme();
  const toneColor = {
    default: colors.text,
    primary: colors.primary,
    success: colors.success,
    danger: colors.danger,
    warning: colors.warning,
    info: colors.info,
  }[tone];

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 10 }}>
      {icon && <Ionicons name={icon} size={15} color={colors.textFaint} />}
      <Text style={{ flex: 1, fontSize: font.sm, color: colors.textMuted }} numberOfLines={1}>
        {label}
      </Text>
      <Text
        style={{ fontSize: font.sm, fontWeight: '600', color: toneColor, flexShrink: 1 }}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  );
}

export function SectionLabel({
  label,
  right,
}: {
  label: string;
  right?: React.ReactNode;
}) {
  const { colors, font } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10, marginTop: 4 }}>
      <Text
        style={{
          flex: 1,
          fontSize: font.xs,
          fontWeight: '700',
          color: colors.textFaint,
          letterSpacing: 1,
          textTransform: 'uppercase',
        }}
      >
        {label}
      </Text>
      {right}
    </View>
  );
}
