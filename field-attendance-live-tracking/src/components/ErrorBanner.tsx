import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';

type Tone = 'danger' | 'warning';

interface ErrorBannerProps {
  title: string;
  message?: string | null;
  code?: string | null;
  hint?: string | null;
  onRetry?: () => void;
  retrying?: boolean;
  tone?: Tone;
  testID?: string;
}

export default function ErrorBanner({
  title,
  message,
  code,
  hint,
  onRetry,
  retrying = false,
  tone = 'danger',
  testID,
}: ErrorBannerProps) {
  const { colors, radius, font } = useTheme();

  const isDanger = tone === 'danger';
  const bgColor = isDanger ? colors.dangerSoft : colors.warningSoft;
  const borderColor = isDanger ? colors.danger + '50' : colors.warning + '50';
  const iconColor = isDanger ? colors.danger : colors.warning;
  const textColor = isDanger ? colors.dangerText : colors.warningText;

  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      style={{
        backgroundColor: bgColor,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor,
        padding: 14,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <Ionicons name="alert-circle" size={18} color={iconColor} style={{ marginTop: 1 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={{ fontSize: font.sm, fontWeight: '700', color: textColor }}>
            {title}
          </Text>
          {hint ? (
            <Text style={{ fontSize: font.xs, color: textColor, opacity: 0.85 }}>{hint}</Text>
          ) : null}
        </View>
      </View>

      {code ? (
        <View
          style={{
            backgroundColor: isDanger ? colors.danger + '15' : colors.warning + '15',
            borderRadius: radius.sm,
            paddingHorizontal: 8,
            paddingVertical: 4,
            alignSelf: 'flex-start',
          }}
        >
          <Text style={{ fontSize: font.xs, fontWeight: '700', color: iconColor, fontVariant: ['tabular-nums'] }}>
            {code}
          </Text>
        </View>
      ) : null}

      {message ? (
        <ScrollView
          horizontal
          style={{
            backgroundColor: isDanger ? colors.danger + '10' : colors.warning + '10',
            borderRadius: radius.sm,
            padding: 8,
            maxHeight: 72,
          }}
          showsHorizontalScrollIndicator={false}
        >
          <Text
            selectable
            style={{ fontSize: font.xs, color: textColor, fontFamily: 'Courier', opacity: 0.9 }}
          >
            {message}
          </Text>
        </ScrollView>
      ) : null}

      {onRetry ? (
        <TouchableOpacity
          onPress={onRetry}
          disabled={retrying}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            alignSelf: 'flex-start',
            backgroundColor: isDanger ? colors.danger + '20' : colors.warning + '20',
            borderRadius: radius.pill,
            paddingHorizontal: 12,
            paddingVertical: 6,
          }}
        >
          <Ionicons
            name={retrying ? 'refresh' : 'refresh-outline'}
            size={13}
            color={iconColor}
          />
          <Text style={{ fontSize: font.xs, fontWeight: '600', color: iconColor }}>
            {retrying ? 'Retrying…' : 'Try again'}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
