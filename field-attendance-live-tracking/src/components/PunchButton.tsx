import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme';
import { Spinner } from './Loader';

interface PunchButtonProps {
  mode: 'in' | 'out';
  enabled: boolean;
  loading?: boolean;
  reason?: string | null;
  onPress: () => void;
}

/** Big clock button styled after the Vefixx reference design. */
export default function PunchButton({ mode, enabled, loading = false, reason, onPress }: PunchButtonProps) {
  const { colors, radius, font } = useTheme();
  const isIn = mode === 'in';

  // Enabled clock-in: bright green pill with dark text. Clock-out: outlined red pill.
  const enabledColors = isIn
    ? { bg: colors.success, text: '#04180F', bubble: 'rgba(4,24,15,0.16)', border: 'transparent' }
    : { bg: colors.dangerSoft, text: '#FB9AAB', bubble: 'rgba(251,113,133,0.14)', border: 'rgba(251,113,133,0.35)' };

  const disabledColors = { bg: colors.surfaceAlt, text: colors.textMuted, bubble: colors.surfaceElevated, border: colors.border };

  const c = enabled ? enabledColors : disabledColors;

  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <Pressable
        testID={`punch-${mode}-button`}
        onPress={enabled && !loading ? onPress : undefined}
        style={({ pressed }) => ({
          width: '100%',
          minHeight: 62,
          borderRadius: 19,
          backgroundColor: c.bg,
          borderWidth: 1,
          borderColor: c.border,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          paddingHorizontal: 20,
          opacity: pressed && enabled ? 0.9 : 1,
        })}
      >
        {loading ? (
          <Spinner size={22} color={c.text} />
        ) : (
          <>
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: c.bubble,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons
                name={enabled ? 'scan-outline' : 'lock-closed-outline'}
                size={20}
                color={c.text}
              />
            </View>
            <Text style={{ fontSize: 16, fontWeight: '800', color: c.text, letterSpacing: -0.2 }}>
              {isIn ? 'Clock In' : 'Clock Out'}
            </Text>
          </>
        )}
      </Pressable>

      <Text style={{ fontSize: 10, color: colors.textFaint, textAlign: 'center' }}>
        {!enabled && reason
          ? reason
          : isIn
            ? 'Tap to begin secure shift tracking'
            : 'Tap to end your shift'}
      </Text>
    </View>
  );
}
