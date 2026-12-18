import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NATIVE_DRIVER, useTheme } from '../theme';

interface SpinnerProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
}

/** Small rotating arc for buttons and inline busy states. */
export function Spinner({ size = 18, color, strokeWidth = 2.5 }: SpinnerProps) {
  const { colors } = useTheme();
  const spin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 720,
        easing: Easing.linear,
        useNativeDriver: NATIVE_DRIVER,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const tint = color ?? colors.primary;

  return (
    <Animated.View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: strokeWidth,
        borderColor: tint,
        borderRightColor: 'transparent',
        borderBottomColor: tint + '55',
        transform: [{ rotate }],
      }}
    />
  );
}

function BounceDot({ delay, color }: { delay: number; color: string }) {
  const value = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(value, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.timing(value, {
          toValue: 0,
          duration: 320,
          easing: Easing.in(Easing.quad),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.delay(240),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, value]);

  const translateY = value.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });
  const opacity = value.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] });

  return (
    <Animated.View
      style={{
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: color,
        opacity,
        transform: [{ translateY }],
      }}
    />
  );
}

interface BrandLoaderProps {
  label?: string;
  compact?: boolean;
}

/** Animated brand loader: pulsing tile, rotating arc, ripple ring and bouncing dots. */
export function BrandLoader({ label = 'Loading…', compact = false }: BrandLoaderProps) {
  const { colors, font, radius } = useTheme();
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const ripple = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 1250,
        easing: Easing.linear,
        useNativeDriver: NATIVE_DRIVER,
      })
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: NATIVE_DRIVER,
        }),
      ])
    );
    const rippleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ripple, {
          toValue: 1,
          duration: 1900,
          easing: Easing.out(Easing.ease),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.timing(ripple, {
          toValue: 0,
          duration: 0,
          useNativeDriver: NATIVE_DRIVER,
        }),
      ])
    );
    spinLoop.start();
    pulseLoop.start();
    rippleLoop.start();
    return () => {
      spinLoop.stop();
      pulseLoop.stop();
      rippleLoop.stop();
    };
  }, [spin, pulse, ripple]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const tileScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const rippleScale = ripple.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.55] });
  const rippleOpacity = ripple.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.32, 0] });

  const tile = compact ? 54 : 76;
  const icon = compact ? 26 : 34;
  const stage = tile + 30;
  const arcSize = tile + 14;

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', gap: compact ? 10 : 18 }}>
      <View style={{ width: stage, height: stage, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View
          style={{
            position: 'absolute',
            width: stage,
            height: stage,
            borderRadius: stage / 2,
            backgroundColor: colors.primary,
            opacity: rippleOpacity,
            transform: [{ scale: rippleScale }],
          }}
        />
        <Animated.View
          style={{
            position: 'absolute',
            width: arcSize,
            height: arcSize,
            borderRadius: arcSize / 2,
            borderWidth: 2.5,
            borderColor: colors.primary + '22',
            borderTopColor: colors.primary,
            borderRightColor: colors.primary + '90',
            transform: [{ rotate }],
          }}
        />
        <Animated.View
          style={{
            width: tile,
            height: tile,
            borderRadius: radius.xxl,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: colors.primary + '55',
            transform: [{ scale: tileScale }],
          }}
        >
          <Ionicons name="navigate" size={icon} color={colors.primary} />
        </Animated.View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: 10 }}>
        <BounceDot delay={0} color={colors.primary} />
        <BounceDot delay={160} color={colors.primary} />
        <BounceDot delay={320} color={colors.primary} />
      </View>

      {label ? (
        <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.textMuted, letterSpacing: 0.3 }}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

export default BrandLoader;
