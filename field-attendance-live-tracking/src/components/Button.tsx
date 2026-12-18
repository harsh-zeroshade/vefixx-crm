import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type PressableProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { Spinner } from './Loader';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'success' | 'outline' | 'warning';
type Size = 'xs' | 'sm' | 'md' | 'lg';

interface ButtonProps extends Omit<PressableProps, 'style'> {
  label: string;
  variant?: Variant;
  size?: Size;
  icon?: keyof typeof Ionicons.glyphMap;
  iconRight?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  testID?: string;
}

export default function Button({
  label,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  fullWidth = false,
  testID,
  onPress,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const { colors, radius, font } = theme;

  const isDisabled = disabled || loading;

  const sizeConfig = {
    xs: { height: 30, px: 10, fontSize: font.xs, iconSize: 12, gap: 4 },
    sm: { height: 36, px: 14, fontSize: font.sm, iconSize: 14, gap: 5 },
    md: { height: 44, px: 18, fontSize: font.base, iconSize: 16, gap: 6 },
    lg: { height: 52, px: 22, fontSize: font.md, iconSize: 18, gap: 7 },
  }[size];

  const variantConfig = {
    primary: {
      bg: colors.primary,
      bgPressed: colors.primaryDark,
      text: colors.onPrimary,
      border: 'transparent' as string,
    },
    secondary: {
      bg: colors.surfaceAlt,
      bgPressed: colors.surfaceElevated,
      text: colors.text,
      border: colors.border,
    },
    danger: {
      bg: colors.danger,
      bgPressed: '#B02020',
      text: '#FFFFFF',
      border: 'transparent' as string,
    },
    ghost: {
      bg: 'transparent',
      bgPressed: colors.primarySoft,
      text: colors.primary,
      border: 'transparent' as string,
    },
    success: {
      bg: colors.success,
      bgPressed: '#0A7840',
      text: '#FFFFFF',
      border: 'transparent' as string,
    },
    outline: {
      bg: 'transparent',
      bgPressed: colors.primarySoft,
      text: colors.primary,
      border: colors.primary,
    },
    warning: {
      bg: colors.warning,
      bgPressed: '#9A5C00',
      text: '#FFFFFF',
      border: 'transparent' as string,
    },
  }[variant];

  return (
    <Pressable
      testID={testID}
      onPress={isDisabled ? undefined : onPress}
      style={({ pressed }) => [
        {
          height: sizeConfig.height,
          paddingHorizontal: sizeConfig.px,
          borderRadius: radius.lg,
          backgroundColor: pressed ? variantConfig.bgPressed : variantConfig.bg,
          borderWidth: variantConfig.border !== 'transparent' ? 1 : 0,
          borderColor: variantConfig.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: sizeConfig.gap,
          alignSelf: fullWidth ? 'stretch' : 'auto',
          opacity: isDisabled ? 0.5 : 1,
        },
      ]}
      {...rest} 
    >
      {loading ? (
        <Spinner size={sizeConfig.iconSize + 2} color={variantConfig.text} />
      ) : (
        <>
          {icon && (
            <Ionicons name={icon} size={sizeConfig.iconSize} color={variantConfig.text} />
          )}
          <Text
            style={{
              fontSize: sizeConfig.fontSize,
              fontWeight: '600',
              color: variantConfig.text,
              letterSpacing: 0.2,
            }}
            numberOfLines={1}
          >
            {label}
          </Text>
          {iconRight && (
            <Ionicons name={iconRight} size={sizeConfig.iconSize} color={variantConfig.text} />
          )}
        </>
      )}
    </Pressable>
  );
}

interface IconButtonProps extends Omit<PressableProps, 'style'> {
  icon: keyof typeof Ionicons.glyphMap;
  size?: number;
  color?: string;
  bg?: string;
  testID?: string;
}

export function IconButton({ icon, size = 20, color, bg, testID, onPress, ...rest }: IconButtonProps) {
  const theme = useTheme();
  const btnColor = color ?? theme.colors.textMuted;
  const btnBg = bg ?? theme.colors.surfaceAlt;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => ({
        width: size + 18,
        height: size + 18,
        borderRadius: (size + 18) / 2,
        backgroundColor: pressed ? theme.colors.surfaceElevated : btnBg,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: theme.colors.border,
      })}
      {...rest}
    >
      <Ionicons name={icon} size={size} color={btnColor} />
    </Pressable>
  );
}

export function Divider({ mx = 0 }: { mx?: number }) {
  const theme = useTheme();
  return (
    <View
      style={{
        height: 1,
        backgroundColor: theme.colors.border,
        marginHorizontal: mx,
      }}
    />
  );
}
