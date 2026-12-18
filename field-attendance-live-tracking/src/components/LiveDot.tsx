import React, { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { NATIVE_DRIVER, useTheme } from '../theme';

interface LiveDotProps {
  color?: string;
  size?: number;
  active?: boolean;
}

export default function LiveDot({ color, size = 9, active = true }: LiveDotProps) {
  const { colors } = useTheme();
  const dotColor = color ?? colors.success;
  const ringAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) return;
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(ringAnim, {
          toValue: 1,
          duration: 1400,
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.timing(ringAnim, {
          toValue: 0,
          duration: 0,
          useNativeDriver: NATIVE_DRIVER,
        }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [active, ringAnim]);

  const containerSize = size * 2.8;
  const ringScale = ringAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 2.8] });
  const ringOpacity = ringAnim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.6, 0.3, 0] });

  return (
    <View style={{ width: containerSize, height: containerSize, alignItems: 'center', justifyContent: 'center' }}>
      {active && (
        <Animated.View
          style={{
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: dotColor,
            transform: [{ scale: ringScale }],
            opacity: ringOpacity,
          }}
        />
      )}
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: dotColor,
          opacity: active ? 1 : 0.4,
        }}
      />
    </View>
  );
}
