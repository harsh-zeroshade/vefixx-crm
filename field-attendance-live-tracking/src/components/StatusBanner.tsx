import React, { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NATIVE_DRIVER, useTheme } from '../theme';

type Tone = 'success' | 'danger' | 'warning' | 'info' | 'neutral';

interface StatusBannerProps {
  tone: Tone;
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  testID?: string;
}

export default function StatusBanner({ tone, title, subtitle, icon, testID }: StatusBannerProps) {
  const { colors, radius, font } = useTheme();

  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [tone, title]);

  const toneMap = {
    success: { bg: colors.successSoft, border: colors.success + '50', icon: colors.success, text: colors.successText, defaultIcon: 'checkmark-circle' as const },
    danger: { bg: colors.dangerSoft, border: colors.danger + '50', icon: colors.danger, text: colors.dangerText, defaultIcon: 'alert-circle' as const },
    warning: { bg: colors.warningSoft, border: colors.warning + '50', icon: colors.warning, text: colors.warningText, defaultIcon: 'warning' as const },
    info: { bg: colors.infoSoft, border: colors.info + '50', icon: colors.info, text: colors.info, defaultIcon: 'information-circle' as const },
    neutral: { bg: colors.surfaceAlt, border: colors.border, icon: colors.textMuted, text: colors.textMuted, defaultIcon: 'radio-button-off' as const },
  }[tone];

  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [6, 0] });

  return (
    <Animated.View
      testID={testID}
      style={{
        opacity: anim,
        transform: [{ translateY }],
        backgroundColor: toneMap.bg,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: toneMap.border,
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: toneMap.icon + '22',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <Ionicons name={icon ?? toneMap.defaultIcon} size={18} color={toneMap.icon} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: font.sm, fontWeight: '700', color: toneMap.text, letterSpacing: 0.1 }}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={{ fontSize: font.xs, color: toneMap.text, opacity: 0.8, marginTop: 2 }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
}
