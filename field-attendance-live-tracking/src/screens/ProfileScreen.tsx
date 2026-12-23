import React, { useState, useSyncExternalStore } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useShift, useShiftTimer } from '../context/ShiftContext';
import { useRuntimeConfig, updateRuntimeConfig } from '../lib/runtimeConfig';
import { apiGet } from '../lib/apiClient';
import { getRequestLog, subscribeRequestLog } from '../lib/apiClient';
import { connectSocket } from '../lib/socketService';
import { formatCurrency, formatDuration, formatRelativeAgo } from '../lib/format';
import { CONTENT_MAX_WIDTH, useTheme } from '../theme';
import Card from '../components/Card';
import Button, { Divider } from '../components/Button';
import StatTile, { InfoRow, SectionLabel } from '../components/StatTile';
import LiveDot from '../components/LiveDot';
import AppDialog from '../components/AppDialog';

export default function ProfileScreen() {
  const { employee, logout } = useAuth();
  const config = useRuntimeConfig();
  const insets = useSafeAreaInsets();
  const { shiftElapsedSeconds } = useShiftTimer();
  const {
    shift,
    hourlyRate,
    permissions, refreshPermissions,
    socket,
    trackingMode,
  } = useShift();
  const theme = useTheme();
  const { colors, radius, font } = theme;

  const requestLog = useSyncExternalStore(subscribeRequestLog, getRequestLog, getRequestLog);

  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [baseUrlDraft, setBaseUrlDraft] = useState(config.baseUrl);
  const [socketPathDraft, setSocketPathDraft] = useState(config.socketPath);
  const [healthState, setHealthState] = useState<'idle' | 'checking' | 'ok' | 'fail'>('idle');

  const initials = employee?.name
    ? employee.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : '??';

  const socketStateColor = {
    connected: colors.success,
    connecting: colors.warning,
    reconnecting: colors.warning,
    disconnected: colors.danger,
  }[socket.state] ?? colors.textFaint;

  const handleLogout = async () => {
    setLoggingOut(true);
    try { await logout(); } finally { setLoggingOut(false); setLogoutDialogVisible(false); }
  };

  const testConnection = async () => {
    updateRuntimeConfig({ baseUrl: baseUrlDraft, socketPath: socketPathDraft });
    setHealthState('checking');
    try {
      await apiGet('/api/health', { timeoutMs: 8000, skipAuth: true } as any);
      setHealthState('ok');
    } catch { setHealthState('fail'); }
  };

  const permissionRows = [
    { key: 'camera', label: 'Camera', icon: 'camera-outline' as const },
    { key: 'locationForeground', label: 'Location (Foreground)', icon: 'location-outline' as const },
    { key: 'locationBackground', label: 'Location (Background)', icon: 'map-outline' as const },
  ] as const;

  const inputStyle = {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: font.sm,
    color: colors.text,
  };

  const permColor = (s: string) => s === 'granted' ? colors.success : s === 'denied' ? colors.danger : colors.textFaint;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100 + insets.bottom, paddingTop: insets.top + 12 }}
      >
        {/* ── Page title ── */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="person" size={20} color={colors.primary} />
          </View>
          <View>
            <Text style={{ fontSize: font.xxl, fontWeight: '800', color: colors.text }}>Profile</Text>
            <Text style={{ fontSize: font.sm, color: colors.textMuted }}>Account & settings</Text>
          </View>
        </View>

        {/* ── Employee card ── */}
        <Card style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 }}>
            <View
              style={{
                width: 60,
                height: 60,
                borderRadius: 30,
                backgroundColor: colors.primarySoft,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: colors.primary + '50',
              }}
            >
              <Text style={{ fontSize: font.xl, fontWeight: '800', color: colors.primary }}>{initials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.text }} numberOfLines={1}>
                {employee?.name ?? '—'}
              </Text>
              <Text style={{ fontSize: font.sm, color: colors.textMuted }} numberOfLines={1}>
                {employee?.role ?? 'Field Worker'} · {employee?.employeeCode ?? '—'}
              </Text>
              {employee?.email && (
                <Text style={{ fontSize: font.xs, color: colors.textFaint, marginTop: 2 }} numberOfLines={1}>
                  {employee.email}
                </Text>
              )}
            </View>
          </View>

          <View style={{ gap: 0, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
            <InfoRow label="Hourly Rate" value={formatCurrency(hourlyRate)} icon="cash-outline" tone="success" />
            {employee?.phone && <InfoRow label="Phone" value={employee.phone} icon="call-outline" />}
            {shift && (
              <InfoRow
                label="Current shift duration"
                value={formatDuration(shiftElapsedSeconds)}
                icon="time-outline"
                tone="primary"
              />
            )}
          </View>
        </Card>

        {/* ── Backend connection ── */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel label="Backend Connection" />

          <View style={{ gap: 10 }}>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>API Base URL</Text>
                <TextInput style={inputStyle} value={baseUrlDraft} onChangeText={setBaseUrlDraft} autoCapitalize="none" autoCorrect={false} placeholderTextColor={colors.textFaint} />
              </View>
              <View style={{ gap: 6 }}>
                <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>Socket.io Path</Text>
                <TextInput style={inputStyle} value={socketPathDraft} onChangeText={setSocketPathDraft} autoCapitalize="none" autoCorrect={false} placeholderTextColor={colors.textFaint} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Button
                  label="Test Connection"
                  variant="outline"
                  size="sm"
                  icon="wifi-outline"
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
              <Button
                label="Reconnect Socket"
                variant="secondary"
                size="sm"
                icon="refresh-outline"
                onPress={() => connectSocket()}
              />
          </View>

          {/* Request log */}
          {requestLog.length > 0 && (
            <>
              <Divider mx={-16} />
              <View style={{ paddingTop: 10, gap: 6 }}>
                <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.textFaint, letterSpacing: 0.6, textTransform: 'uppercase' }}>
                  Recent Requests
                </Text>
                {requestLog.slice(0, 6).map((entry) => (
                  <View
                    key={entry.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      backgroundColor: colors.surfaceAlt,
                      borderRadius: radius.sm,
                      padding: 8,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: entry.ok ? colors.success : colors.danger,
                      }}
                    />
                    <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.textFaint, width: 36 }}>
                      {entry.method}
                    </Text>
                    <Text style={{ flex: 1, fontSize: font.xs, color: colors.textMuted }} numberOfLines={1}>
                      {entry.path}
                    </Text>
                    <Text style={{ fontSize: font.xs, color: entry.ok ? colors.success : colors.danger, fontWeight: '600' }}>
                      {entry.status ?? 'ERR'}
                    </Text>
                    <Text style={{ fontSize: font.xs, color: colors.textFaint }}>
                      {entry.durationMs}ms
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </Card>

        {/* ── Permissions ── */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel
            label="Device Permissions"
            right={
              <Button label="Refresh" variant="ghost" size="xs" icon="refresh-outline" onPress={refreshPermissions} />
            }
          />
          {permissionRows.map(({ key, label, icon }) => {
            const status = permissions[key];
            return (
              <View
                key={key}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 10,
                  borderTopWidth: key === 'camera' ? 0 : 1,
                  borderTopColor: colors.borderSubtle,
                }}
              >
                <Ionicons name={icon} size={16} color={colors.textFaint} />
                <Text style={{ flex: 1, fontSize: font.sm, color: colors.textMuted }}>{label}</Text>
                <View
                  style={{
                    backgroundColor: permColor(status) + '20',
                    borderRadius: radius.pill,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderWidth: 1,
                    borderColor: permColor(status) + '40',
                  }}
                >
                  <Text style={{ fontSize: font.xs, fontWeight: '700', color: permColor(status) }}>
                    {status.toUpperCase()}
                  </Text>
                </View>
              </View>
            );
          })}
        </Card>

        {/* ── Live tracking diagnostics ── */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel label="Live Tracking" />
          <View style={{ gap: 8 }}>
            <InfoRow
              label="Socket state"
              value={socket.state}
              icon="radio-outline"
              tone={socket.state === 'connected' ? 'success' : socket.state === 'disconnected' ? 'danger' : 'warning'}
            />
            <InfoRow
              label="Tracking mode"
              value={trackingMode}
              icon="hardware-chip-outline"
            />
            {socket.lastEmitAt && (
              <InfoRow label="Last ping" value={formatRelativeAgo(socket.lastEmitAt)} icon="time-outline" />
            )}
            {socket.lastAckAt && (
              <InfoRow label="Last ack" value={formatRelativeAgo(socket.lastAckAt)} icon="checkmark-circle-outline" tone="success" />
            )}
            {socket.queued > 0 && (
              <InfoRow label="Queued pings" value={String(socket.queued)} icon="cloud-upload-outline" tone="warning" />
            )}
            {socket.error && (
              <View style={{ backgroundColor: colors.dangerSoft, borderRadius: radius.sm, padding: 8, borderWidth: 1, borderColor: colors.danger + '30' }}>
                <Text style={{ fontSize: font.xs, color: colors.dangerText }}>{socket.error}</Text>
              </View>
            )}
          </View>

          {/* Recent pings */}
          {socket.pings.slice(0, 5).length > 0 && (
            <>
              <Divider mx={-16} />
              <View style={{ paddingTop: 10, gap: 4 }}>
                <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.textFaint, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 4 }}>
                  Recent Pings
                </Text>
                {socket.pings.slice(0, 5).map((ping) => (
                  <View
                    key={ping.id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      backgroundColor: colors.surfaceAlt,
                      borderRadius: radius.sm,
                      padding: 8,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 6, height: 6, borderRadius: 3,
                        backgroundColor:
                          ping.status === 'acked' ? colors.success :
                          ping.status === 'sent' ? colors.primary :
                          ping.status === 'failed' ? colors.danger : colors.textFaint,
                      }}
                    />
                    <Text style={{ flex: 1, fontSize: font.xs, color: colors.textMuted }}>
                      {ping.lat.toFixed(5)}, {ping.lng.toFixed(5)}
                    </Text>
                    <Text style={{ fontSize: font.xs, color: colors.textFaint, fontWeight: '600' }}>
                      {ping.status}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </Card>

        {/* ── Sign out ── */}
        <Card style={{ marginBottom: 14 }}>
          <Button
            label="Sign Out"
            variant="danger"
            size="md"
            icon="log-out-outline"
            fullWidth
            onPress={() => setLogoutDialogVisible(true)}
          />
        </Card>
      </ScrollView>

      <AppDialog
        visible={logoutDialogVisible}
        tone="warning"
        icon="log-out-outline"
        title="Sign Out"
        description="You'll need to sign in again. Any active shift tracking will stop."
        onRequestClose={() => setLogoutDialogVisible(false)}
        actions={[
          { label: 'Sign Out', variant: 'danger', onPress: handleLogout, loading: loggingOut },
          { label: 'Cancel', variant: 'secondary', onPress: () => setLogoutDialogVisible(false) },
        ]}
      />
    </View>
  );
}
