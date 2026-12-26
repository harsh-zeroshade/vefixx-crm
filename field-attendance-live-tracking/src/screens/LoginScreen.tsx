import React, { useEffect, useState } from 'react';
import {
  Image,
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
import { useRuntimeConfig, updateRuntimeConfig, isWeb } from '../lib/runtimeConfig';
import { apiGet, toApiError } from '../lib/apiClient';
import { presentError } from '../lib/errorHints';
import { CONTENT_MAX_WIDTH, MONO_FONT, useTheme } from '../theme';
import Button from '../components/Button';
import Card from '../components/Card';
import ErrorBanner from '../components/ErrorBanner';

type LoginField = 'email' | 'employee_id' | 'username';

export default function LoginScreen() {
  const { login, verifyEmail, resendVerification, sessionNotice, clearNotice } = useAuth();
  const config = useRuntimeConfig();
  const theme = useTheme();
  const { colors, radius, font } = theme;
  const insets = useSafeAreaInsets();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [baseUrlDraft, setBaseUrlDraft] = useState(config.baseUrl);
  const [socketPathDraft, setSocketPathDraft] = useState(config.socketPath);
  const [healthState, setHealthState] = useState<'idle' | 'checking' | 'ok' | 'fail'>('idle');

  // Email verification step
  const [verifyEmailFor, setVerifyEmailFor] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000);
    return () => clearInterval(timer);
  }, [cooldown > 0]);

  const handleLogin = async () => {
    setFieldError(null);
    setError(null);
    if (!identifier.trim()) { setFieldError('Employee ID or email is required'); return; }
    if (password.length < 4) { setFieldError('Password must be at least 4 characters'); return; }
    setSubmitting(true);
    try {
      await login(identifier.trim(), password);
    } catch (e) {
      const apiErr = toApiError(e);
      if (apiErr.code === 'EMAIL_NOT_VERIFIED') {
        const fromMessage = /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/.exec(
          apiErr.backendMessage ?? apiErr.message ?? ''
        )?.[1];
        const target = fromMessage ?? (identifier.includes('@') ? identifier.trim().toLowerCase() : '');
        setVerifyEmailFor(target || identifier.trim().toLowerCase());
        setCode('');
        setVerifyError(null);
        setNotice(null);
        setCooldown(45);
        return;
      }
      const ep = presentError(apiErr);
      setError(ep.hint ?? ep.title);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async () => {
    if (!verifyEmailFor) return;
    setVerifyError(null);
    if (!/^\d{6}$/.test(code.trim())) {
      setVerifyError('Enter the 6-digit code from your email.');
      return;
    }
    setVerifying(true);
    try {
      await verifyEmail(verifyEmailFor, code.trim());
    } catch (e) {
      const apiErr = toApiError(e);
      setVerifyError(apiErr.backendMessage ?? presentError(apiErr).hint);
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!verifyEmailFor) return;
    setVerifyError(null);
    setNotice(null);
    setResending(true);
    try {
      const res = await resendVerification(verifyEmailFor);
      setNotice(res.message ?? 'We sent a new code to your email.');
      setCooldown(45);
    } catch (e) {
      const apiErr = toApiError(e);
      setVerifyError(apiErr.backendMessage ?? presentError(apiErr).hint);
    } finally {
      setResending(false);
    }
  };

  const resetVerification = () => {
    setVerifyEmailFor(null);
    setCode('');
    setVerifyError(null);
    setNotice(null);
  };

  const testConnection = async () => {
    updateRuntimeConfig({ baseUrl: baseUrlDraft, socketPath: socketPathDraft });
    setHealthState('checking');
    try {
      await apiGet('/api/health', { timeoutMs: 8000, skipAuth: true } as any);
      setHealthState('ok');
    } catch {
      setHealthState('fail');
    }
  };

  const fieldLabel = {
    fontFamily: MONO_FONT,
    fontSize: 10,
    fontWeight: '600' as const,
    letterSpacing: 1,
    textTransform: 'uppercase' as const,
    color: '#C6D0DF',
  };

  const shell = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 11,
    minHeight: 54,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  };

  const inputText = {
    flex: 1,
    color: colors.text,
    fontSize: font.base,
    fontWeight: '600' as const,
    paddingVertical: 12,
  };

  const smallInput = {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: font.base,
    color: colors.text,
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        style={{ width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ── Top bar ── */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: insets.top + 12,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              minHeight: 34,
              paddingHorizontal: 12,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: 'rgba(255,255,255,0.035)',
            }}
          >
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success }} />
            <Text style={{ fontFamily: MONO_FONT, fontSize: 9, letterSpacing: 0.8, color: '#A5B3C8' }}>
              SERA NODE · LIVE
            </Text>
          </View>
        </View>

        <View style={{ flex: 1, justifyContent: 'center', paddingTop: 36, paddingBottom: 18 }}>
          {/* ── Brand ── */}
          <View style={{ alignItems: 'center', marginBottom: 28 }}>
            <Image
              source={require('../../assets/sera-logo.png')}
              style={{ width: 210, height: 80 }}
              resizeMode="contain"
              accessibilityLabel="SERA by Vefixx"
            />
          </View>

          {/* ── Session notice ── */}
          {sessionNotice && (
            <View
              style={{
                backgroundColor: colors.warningSoft,
                borderRadius: radius.lg,
                borderWidth: 1,
                borderColor: colors.warning + '50',
                padding: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                marginBottom: 16,
              }}
            >
              <Ionicons name="warning-outline" size={16} color={colors.warning} />
              <Text style={{ flex: 1, fontSize: font.sm, color: colors.warningText }}>{sessionNotice}</Text>
              <Pressable onPress={clearNotice}>
                <Ionicons name="close" size={16} color={colors.warningText} />
              </Pressable>
            </View>
          )}

          {/* ── Auth card ── */}
          <Card style={{ paddingHorizontal: 20, paddingVertical: 24, gap: 18 }}>
            {verifyEmailFor ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 26, fontWeight: '800', color: colors.text, letterSpacing: -1 }}>
                      Verify Email
                    </Text>
                    <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 6, lineHeight: 18 }}>
                      Enter the 6-digit code we sent to{' '}
                      <Text style={{ color: colors.text, fontWeight: '700' }}>{verifyEmailFor}</Text>.
                    </Text>
                  </View>
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 12,
                      backgroundColor: colors.primarySoft,
                      borderWidth: 1,
                      borderColor: colors.primary + '38',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="mail-unread-outline" size={20} color={colors.accent} />
                  </View>
                </View>

                {verifyError && <ErrorBanner title="Verification failed" hint={verifyError} tone="danger" />}
                {notice && (
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      backgroundColor: colors.successSoft,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: colors.success + '40',
                      padding: 12,
                    }}
                  >
                    <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                    <Text style={{ flex: 1, fontSize: font.sm, color: colors.successText }}>{notice}</Text>
                  </View>
                )}

                <TextInput
                  testID="verify-code"
                  style={{
                    backgroundColor: colors.surfaceAlt,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingHorizontal: 14,
                    paddingVertical: 13,
                    fontSize: 26,
                    fontWeight: '700',
                    color: colors.text,
                    textAlign: 'center',
                    letterSpacing: 10,
                    fontFamily: MONO_FONT,
                  }}
                  value={code}
                  onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={6}
                  placeholder="••••••"
                  placeholderTextColor={colors.textFaint}
                  onSubmitEditing={handleVerify}
                  returnKeyType="done"
                />

                <Button
                  testID="verify-submit"
                  label="Verify & Sign In"
                  variant="primary"
                  size="lg"
                  icon="shield-checkmark-outline"
                  loading={verifying}
                  disabled={code.length !== 6}
                  fullWidth
                  onPress={handleVerify}
                />

                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <Pressable onPress={resetVerification} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6 }}>
                    <Ionicons name="arrow-back" size={14} color={colors.textMuted} />
                    <Text style={{ fontSize: font.sm, color: colors.textMuted, fontWeight: '600' }}>Use another email</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleResend}
                    disabled={resending || cooldown > 0}
                    accessibilityRole="button"
                    style={{ paddingVertical: 6, opacity: resending || cooldown > 0 ? 0.5 : 1 }}
                  >
                    <Text style={{ fontSize: font.sm, color: colors.accent, fontWeight: '700' }}>
                      {resending ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                    </Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <View style={{ marginBottom: 2 }}>
                  <Text style={{ fontSize: 26, fontWeight: '800', color: colors.text, letterSpacing: -1 }}>
                    Sign In
                  </Text>
                  <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 6 }}>
                    Employee access · Vefixx work zone
                  </Text>
                </View>

                {error && <ErrorBanner title="Sign in failed" hint={error} tone="danger" />}

                {/* Identifier */}
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={fieldLabel}>Employee ID / Email</Text>
                    <Text style={{ fontFamily: MONO_FONT, fontSize: 8, color: colors.textFaint }}>EMP ID</Text>
                  </View>
                  <View style={shell}>
                    <Ionicons name="person-outline" size={17} color={colors.textFaint} />
                    <TextInput
                      testID="login-identifier"
                      style={inputText}
                      value={identifier}
                      onChangeText={setIdentifier}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      textContentType="username"
                      keyboardType="email-address"
                      placeholder="e.g. EMP-1042 or email"
                      placeholderTextColor={colors.textFaint}
                      onSubmitEditing={handleLogin}
                      returnKeyType="next"
                    />
                    {identifier.length > 0 && (
                      <Pressable onPress={() => setIdentifier('')} hitSlop={8} accessibilityLabel="Clear employee ID">
                        <Ionicons name="close" size={16} color={colors.textFaint} />
                      </Pressable>
                    )}
                  </View>
                </View>

                {/* Password */}
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={fieldLabel}>Password</Text>
                    <Text style={{ fontFamily: MONO_FONT, fontSize: 8, color: colors.textFaint }}>
                      {password.length} / 4 minimum
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={[shell, { flex: 1 }]}>
                      <Ionicons name="lock-closed-outline" size={17} color={colors.textFaint} />
                      <TextInput
                        testID="login-password"
                        style={inputText}
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry={!showPassword}
                        autoCapitalize="none"
                        autoComplete="password"
                        textContentType="password"
                        placeholder="Minimum 4 characters"
                        placeholderTextColor={colors.textFaint}
                        onSubmitEditing={handleLogin}
                        returnKeyType="done"
                      />
                    </View>
                    <Pressable
                      onPress={() => setShowPassword(v => !v)}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                      hitSlop={6}
                      style={{
                        width: 54,
                        height: 54,
                        borderRadius: 16,
                        backgroundColor: colors.surfaceAlt,
                        borderWidth: 1,
                        borderColor: colors.border,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.textMuted} />
                    </Pressable>
                  </View>
                </View>

                {fieldError && (
                  <Text style={{ fontSize: font.xs, color: colors.danger }}>{fieldError}</Text>
                )}

                <Button
                  testID="login-submit"
                  label="Sign In"
                  variant="primary"
                  size="lg"
                  icon="log-in-outline"
                  loading={submitting}
                  fullWidth
                  onPress={handleLogin}
                />

                <Text style={{ fontFamily: MONO_FONT, fontSize: 8, letterSpacing: 0.6, color: colors.textFaint, textAlign: 'center', marginTop: 2 }}>
                  SERA by Vefixx · Secure workforce operations
                </Text>
              </>
            )}
          </Card>

          {/* ── Backend settings — web preview only, hidden in the APK ── */}
          {isWeb && (
            <View style={{ marginTop: 12 }}>
              <Pressable
                onPress={() => setSettingsOpen(v => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 4 }}
              >
                <Ionicons name="settings-outline" size={15} color={colors.textFaint} />
                <Text style={{ flex: 1, fontSize: font.sm, color: colors.textFaint, fontWeight: '500' }}>
                  Backend Connection
                </Text>
                <Ionicons name={settingsOpen ? 'chevron-up' : 'chevron-down'} size={15} color={colors.textFaint} />
              </Pressable>

              {settingsOpen && (
                <Card tone="alt" style={{ gap: 14, marginTop: 4 }}>
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>API Base URL</Text>
                    <TextInput
                      style={smallInput}
                      value={baseUrlDraft}
                      onChangeText={setBaseUrlDraft}
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="http://192.168.x.x:4000"
                      placeholderTextColor={colors.textFaint}
                    />
                  </View>
                  <View style={{ gap: 6 }}>
                    <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>Socket.io Path</Text>
                    <TextInput
                      style={smallInput}
                      value={socketPathDraft}
                      onChangeText={setSocketPathDraft}
                      autoCapitalize="none"
                      autoCorrect={false}
                      placeholder="/socket.io"
                      placeholderTextColor={colors.textFaint}
                    />
                  </View>

                  <View style={{ gap: 8 }}>
                    <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>Login Field</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {(['email', 'employee_id', 'username'] as LoginField[]).map((f) => {
                        const active = config.loginField === f;
                        return (
                          <Pressable
                            key={f}
                            onPress={() => updateRuntimeConfig({ loginField: f })}
                            style={{
                              flex: 1,
                              paddingVertical: 7,
                              borderRadius: radius.sm,
                              backgroundColor: active ? colors.primarySoft : colors.surfaceAlt,
                              borderWidth: 1,
                              borderColor: active ? colors.primary + '60' : colors.border,
                              alignItems: 'center',
                            }}
                          >
                            <Text style={{ fontSize: font.xs, fontWeight: '600', color: active ? colors.accent : colors.textMuted }}>
                              {f === 'employee_id' ? 'Emp ID' : f.charAt(0).toUpperCase() + f.slice(1)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Button
                      label="Test Connection"
                      variant="outline"
                      size="sm"
                      icon={healthState === 'checking' ? 'refresh' : 'wifi-outline'}
                      loading={healthState === 'checking'}
                      onPress={testConnection}
                    />
                    {healthState === 'ok' && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="checkmark-circle" size={15} color={colors.success} />
                        <Text style={{ fontSize: font.xs, color: colors.success, fontWeight: '600' }}>Connected</Text>
                      </View>
                    )}
                    {healthState === 'fail' && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name="close-circle" size={15} color={colors.danger} />
                        <Text style={{ fontSize: font.xs, color: colors.danger, fontWeight: '600' }}>Unreachable</Text>
                      </View>
                    )}
                  </View>
                </Card>
              )}
            </View>
          )}

          <Text style={{ fontSize: font.xs, color: colors.textFaint, textAlign: 'center', marginTop: 28 }}>
            SERA by Vefixx
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
