import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CompositeScreenProps } from '@react-navigation/native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { useAuth } from '../context/AuthContext';
import { apiGet } from '../lib/apiClient';
import { listDailyTasks, updateDailyTask } from '../lib/dailyTasks';
import type { DailyTask } from '../types';
import { useShift, useShiftTimer } from '../context/ShiftContext';
import { isWeb } from '../lib/runtimeConfig';
import {
  formatAccuracy,
  formatDistance,
  formatDuration,
  formatIstTime,
  formatRelativeAgo,
  formatTime,
  toLocalDateKey,
} from '../lib/format';
import { MONO_FONT, useTheme } from '../theme';
import type { RootStackParamList, MainTabParamList } from '../navigation/types';
import Screen from '../components/Screen';
import Card from '../components/Card';
import StatusBanner from '../components/StatusBanner';
import ErrorBanner from '../components/ErrorBanner';
import { InfoRow } from '../components/StatTile';
import LiveDot from '../components/LiveDot';
import PunchButton from '../components/PunchButton';
import SiteRadar from '../components/SiteRadar';
import Button from '../components/Button';
import Skeleton, { SkeletonCard } from '../components/Skeleton';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Home'>,
  NativeStackScreenProps<RootStackParamList>
>;

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function nextTaskStatus(status: DailyTask['status']): DailyTask['status'] {
  if (status === 'pending') return 'in_progress';
  if (status === 'in_progress') return 'completed';
  return 'pending';
}

const monoLabel = {
  fontFamily: MONO_FONT,
  fontSize: 9,
  letterSpacing: 1,
  textTransform: 'uppercase' as const,
  color: '#5B708E',
};

const cardTitle = {
  fontSize: 12,
  fontWeight: '700' as const,
  color: '#BCC8D9',
  letterSpacing: 0.4,
};

function chipStyle(colors: { border: string }) {
  return {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'rgba(255,255,255,0.025)',
  };
}

export default function HomeScreen({ navigation }: Props) {
  const { employee } = useAuth();
  const theme = useTheme();
  const { colors, radius, font } = theme;
  const insets = useSafeAreaInsets();

  const {
    site, siteLoading, siteError, refreshSite, refreshHistory,
    fix, gpsStatus, geo,
    shift, attendanceSummary,
    history,
    refreshPermissions,
    punch,
    trackingMode,
    socket,
    upgradeTracking,
    trackingWarning, dismissTrackingWarning,
  } = useShift();

  const { shiftElapsedSeconds } = useShiftTimer();

  // Office hours come from the employee's assigned site (with defaults while loading).
  const officeHours = {
    shiftStart: site?.shiftStart || '10:00',
    lateAfter: site?.lateAfter || '10:20',
    lunchStart: site?.lunchStart || '13:45',
    lunchEnd: site?.lunchEnd || '14:30',
    shiftEnd: site?.shiftEnd || '19:00',
    overtimeAfter: site?.overtimeAfter || '19:30',
  };
  const [refreshing, setRefreshing] = useState(false);
  const [now, setNow] = useState(new Date());
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [tasksLoading, setTasksLoading] = useState(true);
  const [taskBusyId, setTaskBusyId] = useState<number | null>(null);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [holidays, setHolidays] = useState<{ id: number; name: string; date: string; is_optional: boolean }[]>([]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadHolidays = useCallback(async () => {
    try {
      const payload = await apiGet<{ holidays?: { id: number; name: string; date: string; is_optional: boolean }[] }>('/api/holidays?limit=3', { timeoutMs: 15_000 });
      setHolidays(Array.isArray(payload?.holidays) ? payload.holidays : []);
    } catch {
      setHolidays([]);
    }
  }, []);

  const loadTasks = useCallback(async () => {
    setTaskError(null);
    try {
      setTasks(await listDailyTasks());
    } catch {
      setTaskError('Could not load tasks.');
    } finally {
      setTasksLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
    void loadHolidays();
  }, [loadTasks, loadHolidays]);

  const toggleTask = useCallback(async (task: DailyTask) => {
    const next = nextTaskStatus(task.status);
    setTaskError(null);
    setTaskBusyId(task.id);
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: next } : t)));
    try {
      const updated = await updateDailyTask({ id: task.id, status: next });
      if (updated) {
        setTasks((prev) => prev.map((t) => (t.id === task.id ? updated : t)));
      }
    } catch {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: task.status } : t)));
      setTaskError('Could not update task. Try again.');
    } finally {
      setTaskBusyId(null);
    }
  }, []);

  const today = toLocalDateKey(new Date());
  const visibleTasks = tasks.filter((t) => t.task_date === today || (t.task_date < today && t.status !== 'completed'));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refreshSite(true), refreshHistory(), loadTasks(), loadHolidays()]);
    setRefreshing(false);
  }, [refreshSite, refreshHistory, loadTasks, loadHolidays]);

  const initials = employee?.name
    ? employee.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : '?';

  const socketStateColor = {
    connected: colors.success,
    connecting: colors.warning,
    reconnecting: colors.warning,
    disconnected: colors.danger,
  }[socket.state] ?? colors.textFaint;

  // ── Live clock ──
  const hours12 = now.getHours() % 12 || 12;
  const hh = String(hours12).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';
  const dateLine = now.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
  const dateChip = now.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });

  // ── This week summary (Monday–Saturday, 48h target) ──
  const week = useMemo(() => {
    const base = new Date();
    base.setHours(0, 0, 0, 0);
    const mondayOffset = (base.getDay() + 6) % 7;
    const monday = new Date(base);
    monday.setDate(base.getDate() - mondayOffset);
    const dayKeys: string[] = [];
    const dayHours: number[] = [];
    const dayNames = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    for (let i = 0; i < 6; i += 1) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const key = toLocalDateKey(d);
      dayKeys.push(key);
      let sum = 0;
      for (const r of history) {
        if (r.date === key && r.status === 'completed') sum += r.totalHours || 0;
      }
      dayHours.push(sum);
    }
    const total = dayHours.reduce((a, b) => a + b, 0);
    const target = 48;
    const pct = Math.min(100, Math.round((total / target) * 100));
    const start = new Date(now.getFullYear(), 0, 1);
    const dayOfYear = Math.floor((base.getTime() - start.getTime()) / 86400000) + 1;
    const weekNo = Math.ceil((dayOfYear + start.getDay() - 1) / 7);
    return { dayKeys, dayHours, dayNames, total, target, pct, remaining: Math.max(0, target - total), weekNo };
  }, [history, today, now.getFullYear()]);

  return (
    <Screen edges={['left', 'right']} noPad>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100 + insets.bottom, paddingTop: insets.top + 8 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
      >
        {/* ── Top bar ── */}
        <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <Image
            source={require('../../assets/sera-logo.png')}
            style={{ width: 96, height: 34 }}
            resizeMode="contain"
            accessibilityLabel="SERA by Vefixx"
          />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 7,
              backgroundColor: 'rgba(47,217,127,0.08)',
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderWidth: 1,
              borderColor: 'rgba(47,217,127,0.25)',
            }}
          >
            <LiveDot color={socketStateColor} size={6} active={socket.state === 'connected'} />
            <Text style={{ fontFamily: MONO_FONT, fontSize: 8, letterSpacing: 0.8, color: socket.state === 'connected' ? colors.success : colors.textMuted }}>
              {socket.state === 'connected' ? 'LIVE' : socket.state === 'connecting' ? 'SYNC' : 'CLOUD'}
            </Text>
          </View>
        </View>

        {/* ── Welcome row ── */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 15,
                backgroundColor: 'rgba(67,136,255,0.15)',
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: 'rgba(67,136,255,0.33)',
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '800', color: '#83B2FF' }}>{initials}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 11, color: '#7286A3', fontWeight: '600', marginBottom: 2 }}>
                {getGreeting()},
              </Text>
              <Text style={{ fontSize: 21, fontWeight: '800', color: colors.text, letterSpacing: -0.9 }} numberOfLines={1}>
                {employee?.name ?? '—'}
              </Text>
            </View>
          </View>
          <View style={chipStyle(colors)}>
            <Text style={{ fontFamily: MONO_FONT, fontSize: 8, color: '#778CA9' }}>{dateChip}</Text>
          </View>
        </View>

        {/* ── Late & overtime mini stats ── */}
        <Text style={{ ...monoLabel, marginHorizontal: 4, marginBottom: 9 }}>Late & overtime (this month)</Text>
        <View
          style={{
            flexDirection: 'row',
            gap: 10,
            marginBottom: 16,
            padding: 10,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface,
          }}
        >
          {[
            { label: 'LATE DAYS', value: attendanceSummary?.lateCount ?? 0, icon: 'alarm-outline' as const, color: colors.warning, bg: 'rgba(244,184,74,0.12)' },
            { label: 'OVERTIME DAYS', value: attendanceSummary?.overtimeCount ?? 0, icon: 'hourglass-outline' as const, color: colors.success, bg: 'rgba(47,217,127,0.12)' },
          ].map((s) => (
            <View
              key={s.label}
              style={{ flex: 1, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: 'rgba(255,255,255,0.018)' }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: s.bg }}>
                  <Ionicons name={s.icon} size={13} color={s.color} />
                </View>
                <Text style={{ fontFamily: MONO_FONT, fontSize: 8, letterSpacing: 0.6, color: '#8EA1BB' }}>{s.label}</Text>
              </View>
              <Text style={{ fontFamily: MONO_FONT, fontSize: 22, marginTop: 10, color: s.color }}>{String(s.value)}</Text>
            </View>
          ))}
        </View>

        {/* ── Geo banners ── */}
        {geo.mocked && (
          <View style={{ marginBottom: 10 }}>
            <StatusBanner tone="danger" icon="warning" title="Mock GPS Detected" subtitle="Disable mock location apps to continue." />
          </View>
        )}
        {fix && !geo.accuracyOk && !geo.mocked && !isWeb && (
          <View style={{ marginBottom: 10 }}>
            <StatusBanner tone="warning" icon="locate-outline" title="Weak GPS Signal" subtitle="Move to open sky for better accuracy." />
          </View>
        )}
        {geo.hasFix && !geo.mocked && geo.accuracyOk && (
          <View style={{ marginBottom: 10 }}>
            <StatusBanner
              testID={geo.inside ? 'banner-inside' : 'banner-outside'}
              tone={geo.inside ? 'success' : geo.lunchBreak ? 'warning' : 'danger'}
              icon={geo.inside ? 'shield-checkmark' : 'shield-outline'}
              title={
                geo.inside
                  ? 'Inside Geofence Zone'
                  : geo.lunchBreak
                    ? 'Lunch Break — Outside Zone Allowed'
                    : 'Outside Geofence Zone'
              }
              subtitle={
                geo.inside
                  ? `${site?.name ?? 'Site'} · ${formatDistance(geo.distance ?? 0)} from centre`
                  : geo.lunchBreak
                    ? `Allowed until ${formatIstTime(officeHours.lunchEnd)}. Return to the zone to punch.`
                    : `${formatDistance(geo.outsideBy)} beyond allowed radius`
              }
            />
          </View>
        )}
        {!geo.hasFix && gpsStatus !== 'idle' && (
          <View style={{ marginBottom: 10 }}>
            <StatusBanner
              testID="banner-acquiring"
              tone="neutral"
              icon="locate-outline"
              title={gpsStatus === 'denied' ? 'Location Permission Denied' : 'Acquiring GPS Signal…'}
              subtitle={
                gpsStatus === 'denied'
                  ? 'Enable location access in app settings.'
                  : 'Please wait while we lock your position.'
              }
            />
          </View>
        )}
        {siteError && (
          <View style={{ marginBottom: 10 }}>
            <ErrorBanner
              testID="site-error"
              title="Could not load site"
              hint={siteError.backendMessage ?? siteError.message}
              code={siteError.code}
              onRetry={refreshSite}
            />
          </View>
        )}
        {gpsStatus === 'denied' && (
          <Card tone="warning" style={{ marginBottom: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="location-outline" size={20} color={colors.warning} />
              <Text style={{ flex: 1, fontSize: font.base, fontWeight: '600', color: colors.warningText }}>
                Location access required
              </Text>
            </View>
            <Text style={{ fontSize: font.sm, color: colors.warningText, lineHeight: 20 }}>
              SERA needs your location to verify you are on-site before clocking in or out.
            </Text>
            <Button label="Allow Location Access" variant="warning" size="sm" icon="location-outline" onPress={refreshPermissions} />
          </Card>
        )}
        {trackingWarning && (
          <Card tone="warning" style={{ marginBottom: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="warning-outline" size={16} color={colors.warning} />
              <Text style={{ flex: 1, fontSize: font.sm, color: colors.warningText }}>{trackingWarning}</Text>
              <TouchableOpacity onPress={dismissTrackingWarning}>
                <Ionicons name="close" size={15} color={colors.warningText} />
              </TouchableOpacity>
            </View>
            {trackingMode !== 'background' && (
              <Button
                label="Upgrade to Background Tracking"
                variant="secondary"
                size="sm"
                icon="arrow-up-circle-outline"
                onPress={upgradeTracking}
              />
            )}
          </Card>
        )}

        {/* ── Site location card ── */}
        {siteLoading ? (
          <View style={{ marginBottom: 14 }}><SkeletonCard lines={4} /></View>
        ) : site ? (
          <Card style={{ marginBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="radio-outline" size={16} color="#7D93B1" />
                <Text style={cardTitle}>SITE LOCATION</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(47,217,127,0.25)', backgroundColor: 'rgba(47,217,127,0.08)' }}>
                <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.success }} />
                <Text style={{ fontFamily: MONO_FONT, fontSize: 7, letterSpacing: 1, color: '#5EE89A' }}>LIVE</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 16, padding: 12, borderRadius: 15, borderWidth: 1, borderColor: colors.border, backgroundColor: 'rgba(255,255,255,0.02)' }}>
              <View style={{ width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(67,136,255,0.14)' }}>
                <Ionicons name="business-outline" size={18} color={colors.accent} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text, letterSpacing: -0.2 }} numberOfLines={2}>{site.name}</Text>
                {site.address && (
                  <Text style={{ fontSize: 10, color: '#6D82A0', marginTop: 2 }} numberOfLines={2}>{site.address}</Text>
                )}
              </View>
              <TouchableOpacity
                onPress={() => refreshSite(true)}
                accessibilityLabel="Refresh GPS location"
                style={{ width: 36, height: 36, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: 'rgba(255,255,255,0.03)', alignItems: 'center', justifyContent: 'center' }}
              >
                <Ionicons name="locate-outline" size={16} color="#7890AC" />
              </TouchableOpacity>
            </View>

            <View style={{ alignItems: 'center', marginBottom: 14 }}>
              <SiteRadar site={site} fix={fix} distance={geo.distance} inside={geo.inside} size={220} />
            </View>

            <View style={{ borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: 6 }}>
              <InfoRow
                label="Distance to centre"
                value={geo.distance !== null ? formatDistance(geo.distance) : '—'}
                icon="navigate-outline"
                tone={geo.inside ? 'success' : geo.distance !== null ? (geo.lunchBreak ? 'warning' : 'danger') : 'default'}
              />
              <InfoRow label="Allowed radius" value={formatDistance(site.allowedRadiusMeters)} icon="radio-button-on-outline" tone="primary" />
              <InfoRow label="GPS accuracy" value={formatAccuracy(fix?.accuracy ?? null)} icon="locate-outline" tone={geo.accuracyOk ? 'success' : 'warning'} />
              <InfoRow label="Signal source" value={isWeb ? 'Browser preview' : 'Device GPS'} icon="hardware-chip-outline" />
            </View>
          </Card>
        ) : null}

        {/* ── Clock card ── */}
        <Card style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {shift ? <LiveDot color={colors.success} size={8} active /> : <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#647A98' }} />}
              <Text style={cardTitle}>{shift ? 'Shift Active' : 'Not Clocked In'}</Text>
            </View>
            <View style={chipStyle(colors)}>
              <Text style={{ fontFamily: MONO_FONT, fontSize: 8, color: '#778CA9' }}>{formatIstTime(officeHours.shiftStart)} — {formatIstTime(officeHours.shiftEnd)}</Text>
            </View>
          </View>

          <View style={{ alignItems: 'center', marginBottom: 16 }}>
            <Text style={monoLabel}>Local time · IST</Text>
            <Text style={{ fontFamily: MONO_FONT, fontSize: 44, color: colors.text, letterSpacing: -2, marginTop: 6, lineHeight: 48 }}>
              {hh}:{mm}
              <Text style={{ fontSize: 18, color: '#637A99', letterSpacing: -0.5 }}>:{ss} {ampm}</Text>
            </Text>
            <Text style={{ fontSize: 10, color: '#6D82A0', marginTop: 6 }}>{dateLine}</Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
            {[
              { label: 'Started', value: shift ? formatTime(shift.punchInAt) : '—', color: '#BBC7D7' },
              { label: 'Elapsed', value: shift ? formatDuration(shiftElapsedSeconds) : '00:00:00', color: '#BBC7D7' },
              { label: 'Zone', value: geo.inside ? 'Inside' : 'Outside', color: geo.inside ? colors.success : colors.danger },
            ].map((s) => (
              <View key={s.label} style={{ flex: 1, paddingVertical: 9, paddingHorizontal: 6, borderRadius: 11, borderWidth: 1, borderColor: 'rgba(132,163,211,0.10)', backgroundColor: 'rgba(255,255,255,0.018)', alignItems: 'center' }}>
                <Text style={{ fontSize: 7, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: '#526783' }}>{s.label}</Text>
                <Text style={{ fontFamily: MONO_FONT, fontSize: 9, color: s.color, marginTop: 4 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {s.value}
                </Text>
              </View>
            ))}
          </View>

          <PunchButton
            mode={shift ? 'out' : 'in'}
            enabled={geo.canPunch}
            loading={punch.loading}
            reason={geo.blockReason}
            onPress={() => navigation.navigate('Selfie', { mode: shift ? 'out' : 'in' })}
          />
        </Card>

        {/* ── Today's tasks ── */}
        <Card style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="list-outline" size={16} color="#7D93B1" />
              <Text style={cardTitle}>Today's tasks</Text>
            </View>
            <TouchableOpacity onPress={() => navigation.navigate('Tasks')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ fontSize: 10, fontWeight: '700', color: '#6EA4FB' }}>Manage</Text>
              <Ionicons name="arrow-up-outline" size={13} color="#6EA4FB" />
            </TouchableOpacity>
          </View>
          {tasksLoading && !tasks.length ? (
            <View style={{ gap: 8 }}>
              <Skeleton height={52} />
              <Skeleton height={52} />
            </View>
          ) : visibleTasks.length === 0 ? (
            <View style={{ alignItems: 'center', gap: 10, paddingVertical: 12 }}>
              <Text style={{ fontSize: 11, color: colors.textMuted }}>No tasks for today.</Text>
              <Button label="Add your own task" variant="secondary" size="sm" icon="add-outline" onPress={() => navigation.navigate('Tasks')} />
            </View>
          ) : (
            <View>
              {visibleTasks.map((task, idx) => {
                const done = task.status === 'completed';
                const inProgress = task.status === 'in_progress';
                const busy = taskBusyId === task.id;
                const chipColor = done ? colors.success : inProgress ? colors.accent : colors.warning;
                return (
                  <TouchableOpacity
                    key={task.id}
                    activeOpacity={0.7}
                    disabled={busy}
                    onPress={() => toggleTask(task)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      paddingVertical: 11,
                      paddingHorizontal: 4,
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderTopColor: 'rgba(132,163,211,0.09)',
                      opacity: busy ? 0.6 : 1,
                    }}
                  >
                    <View
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 7,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 1,
                        borderColor: done ? colors.success : inProgress ? colors.accent : '#405574',
                        backgroundColor: done ? colors.success : 'rgba(255,255,255,0.02)',
                      }}
                    >
                      <Ionicons
                        name={done ? 'checkmark' : inProgress ? 'time-outline' : 'ellipse-outline'}
                        size={13}
                        color={done ? '#04180F' : chipColor}
                      />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        numberOfLines={1}
                        style={{
                          fontSize: 11,
                          fontWeight: '600',
                          color: done ? '#60748F' : '#CBD5E3',
                          textDecorationLine: done ? 'line-through' : 'none',
                        }}
                      >
                        {task.title}
                      </Text>
                      <Text style={{ fontSize: 9, color: '#536984', marginTop: 3 }} numberOfLines={1}>
                        {done ? 'Completed' : inProgress ? 'In progress' : 'Pending'}
                        {task.self_assigned ? ' · My task' : task.project_name ? ` · ${task.project_name}` : ''}
                      </Text>
                    </View>
                    {task.self_assigned && <Ionicons name="person-outline" size={12} color={colors.accent} />}
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity onPress={() => navigation.navigate('Tasks')} style={{ paddingTop: 10 }}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: '#6EA4FB' }}>Open task workspace</Text>
              </TouchableOpacity>
            </View>
          )}
          {taskError ? (
            <Text style={{ fontSize: font.xs, color: colors.danger, marginTop: 8 }}>{taskError}</Text>
          ) : null}
        </Card>

        {/* ── Office hours ── */}
        <Card style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="business-outline" size={16} color="#7D93B1" />
              <Text style={cardTitle}>Office hours · IST</Text>
            </View>
            <View style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 7, backgroundColor: 'rgba(47,217,127,0.12)' }}>
              <Text style={{ fontSize: 8, fontWeight: '800', letterSpacing: 0.5, color: '#59DD94' }}>CURRENT</Text>
            </View>
          </View>
          {[
            { label: 'Shift starts', value: `${formatIstTime(officeHours.shiftStart)} · Late after ${formatIstTime(officeHours.lateAfter)}` },
            { label: 'Lunch window', value: `${formatIstTime(officeHours.lunchStart)} — ${formatIstTime(officeHours.lunchEnd)}` },
            { label: 'Shift ends', value: `${formatIstTime(officeHours.shiftEnd)} · Overtime after ${formatIstTime(officeHours.overtimeAfter)}` },
            { label: 'Working days', value: 'Monday — Saturday' },
          ].map((row, idx) => (
            <View
              key={row.label}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingVertical: 10,
                borderTopWidth: idx === 0 ? 0 : 1,
                borderTopColor: 'rgba(132,163,211,0.08)',
              }}
            >
              <Text style={{ width: 96, fontSize: 9, fontWeight: '700', color: '#657A97' }}>{row.label}</Text>
              <Text style={{ flex: 1, fontSize: 10, fontWeight: '600', color: '#D1D9E6' }}>{row.value}</Text>
            </View>
          ))}
        </Card>

        {/* ── This week ── */}
        <Card style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="pulse-outline" size={16} color="#7D93B1" />
              <Text style={cardTitle}>This week</Text>
            </View>
            <View style={chipStyle(colors)}>
              <Text style={{ fontFamily: MONO_FONT, fontSize: 8, color: '#778CA9' }}>Week {week.weekNo}</Text>
            </View>
          </View>
          <Text style={{ fontFamily: MONO_FONT, fontSize: 30, color: colors.text, letterSpacing: -2 }}>
            {week.total.toFixed(1)}
            <Text style={{ fontSize: 12, color: '#637894', letterSpacing: 0 }}> / {week.target} hours</Text>
          </Text>
          <Text style={{ fontSize: 10, color: '#5F7491', marginTop: 2 }}>
            {week.pct >= 100 ? 'Weekly target complete.' : 'You are on track for your weekly target.'}
          </Text>
          <View style={{ height: 7, marginTop: 14, marginBottom: 8, borderRadius: 99, backgroundColor: 'rgba(255,255,255,0.055)', overflow: 'hidden' }}>
            <View style={{ height: '100%', width: `${Math.max(2, week.pct)}%`, borderRadius: 99, backgroundColor: colors.primary }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 9, color: '#617692' }}>{week.pct}% completed</Text>
            <Text style={{ fontSize: 9, color: '#617692' }}>{week.remaining.toFixed(1)}h remaining</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 5, marginTop: 14 }}>
            {week.dayNames.map((d, i) => {
              const isToday = week.dayKeys[i] === today;
              const h = week.dayHours[i];
              return (
                <View
                  key={d}
                  style={{
                    flex: 1,
                    minHeight: 50,
                    borderRadius: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    borderWidth: 1,
                    borderColor: isToday ? 'rgba(67,136,255,0.32)' : 'rgba(132,163,211,0.11)',
                    backgroundColor: isToday ? 'rgba(67,136,255,0.09)' : 'rgba(255,255,255,0.018)',
                  }}
                >
                  <Text style={{ fontSize: 7, fontWeight: '800', color: isToday ? '#78AAFA' : '#566B87' }}>{d}</Text>
                  <Text style={{ fontFamily: MONO_FONT, fontSize: 8, color: isToday ? '#78AAFA' : '#8598B2' }}>
                    {h > 0 ? `${h.toFixed(1)}h` : '—'}
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>

        {/* ── Upcoming holidays ── */}
        {holidays.length > 0 && (
          <Card style={{ marginBottom: 14 }}>
            <Text style={{ ...monoLabel, marginBottom: 10 }}>Upcoming holidays</Text>
            <View style={{ gap: 8 }}>
              {holidays.map((h) => (
                <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Ionicons name="calendar-outline" size={18} color={colors.accent} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.text }}>
                      {h.name}{h.is_optional ? ' (Optional)' : ''}
                    </Text>
                    <Text style={{ fontSize: font.xs, color: colors.textMuted }}>{h.date}</Text>
                  </View>
                </View>
              ))}
            </View>
          </Card>
        )}

        {/* ── Live tracking diagnostics — web preview only ── */}
        {isWeb && shift && (
          <Card tone="alt" style={{ gap: 10 }}>
            <Text style={monoLabel}>Live Tracking</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: socketStateColor + '15', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: socketStateColor + '40' }}>
                <LiveDot color={socketStateColor} size={7} active={socket.state === 'connected'} />
                <Text style={{ fontSize: font.xs, fontWeight: '600', color: socketStateColor }}>{socket.state}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.surfaceElevated, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.border }}>
                <Ionicons name="hardware-chip-outline" size={12} color={colors.textFaint} />
                <Text style={{ fontSize: font.xs, color: colors.textMuted }}>
                  {trackingMode === 'background' ? 'Background' : trackingMode === 'foreground' ? 'Foreground' : 'None'}
                </Text>
              </View>
              {socket.lastEmitAt && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.surfaceElevated, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.border }}>
                  <Ionicons name="time-outline" size={12} color={colors.textFaint} />
                  <Text style={{ fontSize: font.xs, color: colors.textMuted }}>Last ping {formatRelativeAgo(socket.lastEmitAt)}</Text>
                </View>
              )}
            </View>
          </Card>
        )}
      </ScrollView>
    </Screen>
  );
}
