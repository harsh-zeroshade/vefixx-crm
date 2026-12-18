import React, { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { NATIVE_DRIVER, useTheme } from '../theme';
import Card from './Card';

interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: object;
}

export default function Skeleton({ width = '100%', height = 14, borderRadius, style }: SkeletonProps) {
  const { colors, radius } = useTheme();
  const anim = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(anim, { toValue: 1, duration: 650, useNativeDriver: NATIVE_DRIVER }),
        Animated.timing(anim, { toValue: 0.4, duration: 650, useNativeDriver: NATIVE_DRIVER }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [anim]);

  return (
    <Animated.View
      style={[
        {
          width: width as any,
          height,
          borderRadius: borderRadius ?? radius.sm,
          backgroundColor: colors.shimmer,
          opacity: anim,
        },
        style,
      ]}
    />
  );
}

export function SkeletonCard({ lines = 3 }: { lines?: number }) {
  return (
    <Card>
      <View style={{ gap: 10 }}>
        <Skeleton width="55%" height={20} />
        {Array.from({ length: lines - 1 }).map((_, i) => (
          <Skeleton key={i} width={i % 2 === 0 ? '90%' : '75%'} height={14} />
        ))}
      </View>
    </Card>
  );
}
