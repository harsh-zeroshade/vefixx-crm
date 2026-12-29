import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { toApiError } from '../lib/apiClient';
import { CONTENT_MAX_WIDTH, useTheme } from '../theme';
import Card from '../components/Card';
import Button from '../components/Button';
import ErrorBanner from '../components/ErrorBanner';
import AppDialog from '../components/AppDialog';

const MIN_LENGTH = 8;

function passwordProblem(current: string, next: string, confirm: string): string | null {
  if (!current) return 'Enter your current (temporary) password.';
  if (next.length < MIN_LENGTH) return `New password must be at least ${MIN_LENGTH} characters.`;
  if (!/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) {
    return 'New password must include at least one letter and one number.';
  }
  if (next === current) return 'New password must be different from the temporary password.';
  if (next !== confirm) return 'New password and confirmation do not match.';
  return null;
}

/** Shown once after the first app sign in until the employee replaces the admin's temporary password. */
export default function ChangePasswordScreen() {
  const { employee, changePassword, logout } = useAuth();
  const theme = useTheme();
  const { colors, radius, font } = theme;
  const insets = useSafeAreaInsets();

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const inputStyle = {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: font.base,
    color: colors.text,
  };

  const submit = async () => {
    setError(null);
    const problem = passwordProblem(current, next, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      await changePassword(current, next);
    } catch (e) {
      const apiErr = toApiError(e);
      setError(apiErr.backendMessage ?? apiErr.message ?? 'Could not change the password. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const doLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      setLogoutOpen(false);
    }
  };

  const rules = [
    { ok: next.length >= MIN_LENGTH, label: `At least ${MIN_LENGTH} characters` },
    { ok: /[A-Za-z]/.test(next) && /[0-9]/.test(next), label: 'One letter and one number' },
    { ok: next.length > 0 && next === confirm, label: 'Both passwords match' },
  ];

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={{ width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 28 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ alignItems: 'center', marginBottom: 18 }}>
          <View
            style={{
              width: 58,
              height: 58,
              borderRadius: 29,
              backgroundColor: colors.primarySoft,
              borderWidth: 1,
              borderColor: colors.primary + '45',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="key-outline" size={26} color={colors.accent} />
          </View>
        </View>

        <Card style={{ paddingHorizontal: 20, paddingVertical: 22, gap: 16 }}>
          <View>
            <Text style={{ fontSize: font.xl, fontWeight: '800', color: colors.text, letterSpacing: -0.6 }}>
              Set your new password
            </Text>
            <Text style={{ fontSize: font.sm, color: colors.textMuted, marginTop: 6, lineHeight: 20 }}>
              Hi {employee?.name?.split(' ')[0] || 'there'}, this is your first sign in. Replace the temporary password
              given by your admin to continue.
            </Text>
          </View>

          {error && <ErrorBanner title="Password not changed" hint={error} tone="danger" />}

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>Current / temporary password</Text>
            <TextInput
              testID="change-current-password"
              style={inputStyle}
              value={current}
              onChangeText={setCurrent}
              secureTextEntry={!show}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="password"
              textContentType="password"
              placeholder="Enter the temporary password"
              placeholderTextColor={colors.textFaint}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>New password</Text>
            <TextInput
              testID="change-new-password"
              style={inputStyle}
              value={next}
              onChangeText={setNext}
              secureTextEntry={!show}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              placeholder={`At least ${MIN_LENGTH} characters`}
              placeholderTextColor={colors.textFaint}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>Confirm new password</Text>
            <TextInput
              testID="change-confirm-password"
              style={inputStyle}
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry={!show}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="new-password"
              textContentType="newPassword"
              placeholder="Re-enter the new password"
              placeholderTextColor={colors.textFaint}
              onSubmitEditing={submit}
              returnKeyType="done"
            />
          </View>

          <Pressable
            onPress={() => setShow((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={show ? 'Hide passwords' : 'Show passwords'}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 6 }}
          >
            <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={15} color={colors.textMuted} />
            <Text style={{ fontSize: font.sm, color: colors.textMuted, fontWeight: '600' }}>
              {show ? 'Hide passwords' : 'Show passwords'}
            </Text>
          </Pressable>

          <View style={{ gap: 7 }}>
            {rules.map((r) => (
              <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                <Ionicons
                  name={r.ok ? 'checkmark-circle' : 'ellipse-outline'}
                  size={15}
                  color={r.ok ? colors.success : colors.textFaint}
                />
                <Text style={{ fontSize: font.xs, color: r.ok ? colors.successText : colors.textMuted }}>{r.label}</Text>
              </View>
            ))}
          </View>

          <Button
            testID="change-password-submit"
            label="Save new password"
            variant="primary"
            size="lg"
            icon="shield-checkmark-outline"
            loading={busy}
            disabled={busy}
            fullWidth
            onPress={submit}
          />

          <Pressable
            onPress={() => setLogoutOpen(true)}
            accessibilityRole="button"
            style={{ alignItems: 'center', justifyContent: 'center', minHeight: 44 }}
          >
            <Text style={{ fontSize: font.sm, color: colors.textMuted, fontWeight: '600' }}>Sign out instead</Text>
          </Pressable>
        </Card>
      </ScrollView>

      <AppDialog
        visible={logoutOpen}
        tone="warning"
        icon="log-out-outline"
        title="Sign Out"
        description="Sign out and sign in again later. You must still change the temporary password."
        onRequestClose={() => setLogoutOpen(false)}
        actions={[
          { label: 'Sign Out', variant: 'danger', onPress: doLogout, loading: loggingOut },
          { label: 'Cancel', variant: 'secondary', onPress: () => setLogoutOpen(false) },
        ]}
      />
    </KeyboardAvoidingView>
  );
}
