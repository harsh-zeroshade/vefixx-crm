import React, { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NATIVE_DRIVER, useTheme } from '../theme';
import type { LocationFix, Site } from '../types';
import { bearingDegrees } from '../lib/geo';
import { formatDistance } from '../lib/format';

interface SiteRadarProps {
  site: Site | null;
  fix: LocationFix | null;
  distance: number | null;
  inside: boolean;
  size?: number;
}

export default function SiteRadar({ site, fix, distance, inside, size = 180 }: SiteRadarProps) {
  const { colors, font } = useTheme();
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pulseOpacity = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulseAnim, { toValue: 1.5, duration: 1800, useNativeDriver: NATIVE_DRIVER }),
          Animated.timing(pulseOpacity, { toValue: 0, duration: 1800, useNativeDriver: NATIVE_DRIVER }),
        ]),
        Animated.parallel([
          Animated.timing(pulseAnim, { toValue: 1, duration: 0, useNativeDriver: NATIVE_DRIVER }),
          Animated.timing(pulseOpacity, { toValue: 0.6, duration: 0, useNativeDriver: NATIVE_DRIVER }),
        ]),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, []);

  const center = size / 2;
  const maxDisplayDistance = site ? site.allowedRadiusMeters * 3.5 : 300;
  const zoneRadius = (size * 0.38);

  // Compute user dot position
  let userX = center;
  let userY = center;
  let hasPosition = false;

  if (site && fix && distance !== null) {
    hasPosition = true;
    const bearing = bearingDegrees(site.lat, site.lng, fix.lat, fix.lng);
    const distRatio = Math.min(distance / maxDisplayDistance, 0.92);
    const displayDist = distRatio * (size * 0.44);
    const rad = (bearing * Math.PI) / 180;
    userX = center + displayDist * Math.sin(rad);
    userY = center - displayDist * Math.cos(rad);
  }

  const dotColor = fix?.mocked
    ? colors.warning
    : inside
    ? colors.success
    : colors.danger;

  // Ring colors for the radar
  const ringColor = colors.border;
  const zoneColor = inside ? colors.success : colors.danger;

  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.surfaceAlt,
          borderWidth: 1.5,
          borderColor: colors.border,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {/* Concentric rings */}
        {[0.25, 0.5, 0.75].map((ratio, i) => (
          <View
            key={i}
            style={{
              position: 'absolute',
              width: size * ratio,
              height: size * ratio,
              borderRadius: (size * ratio) / 2,
              borderWidth: 1,
              borderColor: ringColor,
              borderStyle: 'dashed',
              top: center - (size * ratio) / 2,
              left: center - (size * ratio) / 2,
            }}
          />
        ))}

        {/* Crosshair */}
        <View
          style={{
            position: 'absolute',
            width: 1,
            height: size,
            backgroundColor: colors.border,
            left: center,
            top: 0,
            opacity: 0.5,
          }}
        />
        <View
          style={{
            position: 'absolute',
            height: 1,
            width: size,
            backgroundColor: colors.border,
            top: center,
            left: 0,
            opacity: 0.5,
          }}
        />

        {/* Geofence zone circle */}
        <View
          style={{
            position: 'absolute',
            width: zoneRadius * 2,
            height: zoneRadius * 2,
            borderRadius: zoneRadius,
            borderWidth: 2,
            borderColor: zoneColor + '80',
            backgroundColor: zoneColor + '12',
            top: center - zoneRadius,
            left: center - zoneRadius,
          }}
        />

        {/* Site center pin */}
        <View
          style={{
            position: 'absolute',
            width: 10,
            height: 10,
            borderRadius: 5,
            backgroundColor: colors.primary,
            top: center - 5,
            left: center - 5,
            borderWidth: 2,
            borderColor: '#fff',
          }}
        />

        {/* Compass labels */}
        {[
          { label: 'N', top: 4, left: center - 5 },
          { label: 'S', bottom: 4, left: center - 5 },
          { label: 'E', right: 4, top: center - 7 },
          { label: 'W', left: 4, top: center - 7 },
        ].map(({ label, ...pos }) => (
          <Text
            key={label}
            style={{
              position: 'absolute',
              fontSize: 9,
              fontWeight: '700',
              color: colors.textFaint,
              ...pos,
            }}
          >
            {label}
          </Text>
        ))}

        {/* User dot with pulse */}
        {hasPosition && (
          <View
            style={{
              position: 'absolute',
              left: userX - 7,
              top: userY - 7,
              width: 14,
              height: 14,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Animated.View
              style={{
                position: 'absolute',
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: dotColor,
                transform: [{ scale: pulseAnim }],
                opacity: pulseOpacity,
              }}
            />
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 5,
                backgroundColor: dotColor,
                borderWidth: 2,
                borderColor: '#fff',
              }}
            />
          </View>
        )}

        {/* No fix state */}
        {!hasPosition && (
          <View
            style={{
              position: 'absolute',
              left: 0, right: 0, top: 0, bottom: 0,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="locate-outline" size={22} color={colors.textFaint} />
          </View>
        )}
      </View>

      {/* Distance label */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: dotColor,
          }}
        />
        <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>
          {distance !== null
            ? `${formatDistance(distance)} from site centre`
            : 'Acquiring GPS…'}
        </Text>
      </View>

      {/* Zone info */}
      {site && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: zoneColor + '15',
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderWidth: 1,
            borderColor: zoneColor + '40',
          }}
        >
          <Ionicons
            name={inside ? 'shield-checkmark' : 'shield-outline'}
            size={12}
            color={zoneColor}
          />
          <Text style={{ fontSize: font.xs, fontWeight: '700', color: zoneColor }}>
            {inside ? 'Inside Zone' : 'Outside Zone'} · {formatDistance(site.allowedRadiusMeters)} radius
          </Text>
        </View>
      )}
    </View>
  );
}
