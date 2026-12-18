import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NATIVE_DRIVER, useTheme } from '../theme';
import { Spinner } from './Loader';

interface PunchButtonProps {
  mode: 'in' | 'out';
  enabled: boolean;
  loading?: boolean;
  reason?: string | null;
  onPress: () => void;
}

export default function PunchButton({ mode, enabled, loading = false, reason, onPress }: PunchButtonProps) {
  const { colors, radius, font, shadow } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  const isIn = mode === 'in';
  const activeColor = isIn ? colors.success : colors.danger;
  const activeDark = isIn ? '#0A6E3A' : '#B02020';

  useEffect(() => {
    if (!enabled) return;
    const glow = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1, duration: 1600, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(glowAnim, { toValue: 0, duration: 1600, useNativeDriver: NATIVE_DRIVER }),
      ])
    );
    glow.start();
    return () => glow.stop();
  }, [enabled, glowAnim]);

  const handlePressIn = () => {
    if (!enabled) return;
    Animated.spring(scaleAnim, { toValue: 0.96, useNativeDriver: NATIVE_DRIVER }).start();
  };
  const handlePressOut = () => {
    Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: NATIVE_DRIVER, friction: 4 }).start();
  };

  const ringOpacity = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 0.5] });
  const ringScale = glowAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });

  return (
    <View style={{ alignItems: 'center', gap: 12 }}>
      <Animated.View style={{ transform: [{ scale: scaleAnim }], width: '100%' }}>
        {enabled && (
          <Animated.View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              borderRadius: radius.xl,
              backgroundColor: activeColor,
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            }}
          />
        )}

        <Pressable
          testID={`punch-${mode}-button`}
          onPress={enabled && !loading ? onPress : undefined}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          style={[
            {
              height: 64,
              borderRadius: radius.xl,
              backgroundColor: enabled ? activeColor : colors.surfaceAlt,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              borderWidth: enabled ? 0 : 1,
              borderColor: colors.border,
            },
            enabled ? shadow.floating : {},
          ]}
        >
          {loading ? (
            <Spinner size={22} color={enabled ? '#fff' : colors.textMuted} />
          ) : (
            <>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: enabled ? activeDark : colors.surfaceElevated,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons
                  name={enabled ? (isIn ? 'log-in' : 'log-out') : 'lock-closed'}
                  size={18}
                  color={enabled ? '#fff' : colors.textFaint}
                />
              </View>
              <Text
                style={{
                  fontSize: font.lg,
                  fontWeight: '700',
                  color: enabled ? '#FFFFFF' : colors.textMuted,
                  letterSpacing: 0.3,
                }}
              >
                {isIn ? 'Clock In' : 'Clock Out'}
              </Text>
            </>
          )}
        </Pressable>
      </Animated.View>

      {!enabled && reason ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Ionicons name="information-circle-outline" size={13} color={colors.textFaint} />
          <Text style={{ fontSize: font.xs, color: colors.textFaint, textAlign: 'center', flexShrink: 1 }}>
            {reason}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
