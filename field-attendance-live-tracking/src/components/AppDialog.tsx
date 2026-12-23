import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Button from './Button';
import { useTheme } from '../theme';

type Tone = 'default' | 'success' | 'danger' | 'warning' | 'info';

export interface DialogAction {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'success';
  loading?: boolean;
  disabled?: boolean;
}

interface AppDialogProps {
  visible: boolean;
  title: string;
  description?: string;
  backendText?: string | null;
  code?: string | null;
  tone?: Tone;
  icon?: keyof typeof Ionicons.glyphMap;
  actions?: DialogAction[];
  onRequestClose?: () => void;
  children?: React.ReactNode;
  /** Render inside the current screen instead of a native Modal (needed on full-screen modal screens). */
  inline?: boolean;
}

export default function AppDialog({
  visible,
  title,
  description,
  backendText,
  code,
  tone = 'default',
  icon,
  actions = [],
  onRequestClose,
  children,
  inline = false,
}: AppDialogProps) {
  const { colors, radius, font, shadow } = useTheme();

  const toneConfig = {
    default: { icon: colors.primary, iconBg: colors.primarySoft, border: colors.primary + '30' },
    success: { icon: colors.success, iconBg: colors.successSoft, border: colors.success + '30' },
    danger: { icon: colors.danger, iconBg: colors.dangerSoft, border: colors.danger + '30' },
    warning: { icon: colors.warning, iconBg: colors.warningSoft, border: colors.warning + '30' },
    info: { icon: colors.info, iconBg: colors.infoSoft, border: colors.info + '30' },
  }[tone];

  const defaultIcons: Record<Tone, keyof typeof Ionicons.glyphMap> = {
    default: 'information-circle',
    success: 'checkmark-circle',
    danger: 'alert-circle',
    warning: 'warning',
    info: 'information-circle',
  };

  const overlay = (
      <Pressable
        style={{ flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 }}
        onPress={onRequestClose}
      >
        <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 400 }}>
          <View
            style={[
              {
                backgroundColor: colors.surface,
                borderRadius: radius.xxl,
                borderWidth: 1,
                borderColor: toneConfig.border,
                padding: 24,
                width: '100%',
                gap: 16,
              },
              shadow.floating,
            ]}
          >
            {/* Icon */}
            <View style={{ alignItems: 'center' }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: toneConfig.iconBg,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: 1,
                  borderColor: toneConfig.border,
                }}
              >
                <Ionicons
                  name={icon ?? defaultIcons[tone]}
                  size={28}
                  color={toneConfig.icon}
                />
              </View>
            </View>

            {/* Text */}
            <View style={{ gap: 6, alignItems: 'center' }}>
              <Text
                style={{
                  fontSize: font.lg,
                  fontWeight: '700',
                  color: colors.text,
                  textAlign: 'center',
                }}
              >
                {title}
              </Text>
              {description ? (
                <Text
                  style={{
                    fontSize: font.sm,
                    color: colors.textMuted,
                    textAlign: 'center',
                    lineHeight: 20,
                  }}
                >
                  {description}
                </Text>
              ) : null}
            </View>

            {code ? (
              <View
                style={{
                  alignSelf: 'center',
                  backgroundColor: colors.surfaceAlt,
                  borderRadius: radius.sm,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ fontSize: font.xs, fontWeight: '700', color: toneConfig.icon }}>
                  {code}
                </Text>
              </View>
            ) : null}

            {backendText ? (
              <ScrollView
                style={{
                  maxHeight: 80,
                  backgroundColor: colors.surfaceAlt,
                  borderRadius: radius.md,
                  padding: 10,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text
                  selectable
                  style={{ fontSize: font.xs, color: colors.textMuted, fontFamily: 'Courier' }}
                >
                  {backendText}
                </Text>
              </ScrollView>
            ) : null}

            {children}

            {actions.length > 0 && (
              <View style={{ gap: 8, marginTop: 4 }}>
                {actions.map((action, i) => (
                  <Button
                    key={i}
                    label={action.label}
                    variant={action.variant ?? (i === 0 ? 'primary' : 'secondary')}
                    onPress={action.onPress}
                    loading={action.loading}
                    disabled={action.disabled}
                    fullWidth
                    size="md"
                  />
                ))}
              </View>
            )}
          </View>
        </Pressable>
      </Pressable>
  );

  if (inline) {
    if (!visible) return null;
    return (
      <View
        pointerEvents="auto"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 100,
          elevation: 100,
        }}
      >
        {overlay}
      </View>
    );
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onRequestClose}
    >
      {overlay}
    </Modal>
  );
}
