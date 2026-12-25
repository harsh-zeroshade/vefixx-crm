import React, { useCallback, useEffect } from 'react';
import {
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
import { apiGet, apiPut } from '../lib/apiClient';
import { useShift, useShiftTimer } from '../context/ShiftContext';
import { isWeb } from '../lib/runtimeConfig';
import { formatCurrency, formatDistance, formatDuration, formatAccuracy, formatRelativeAgo, formatTime } from '../lib/format';
import { useTheme } from '../theme';
import type { RootStackParamList, MainTabParamList } from '../navigation/types';
import Screen from '../components/Screen';
import Card from '../components/Card';
import StatusBanner from '../components/StatusBanner';
import ErrorBanner from '../components/ErrorBanner';
import StatTile, { InfoRow, SectionLabel } from '../components/StatTile';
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

type DailyTask = {
  id: number;
  title: string;
  description?: string | null;
  status: 'pending' | 'in_progress' | 'completed';
  task_date: string;
  project_name?: string | null;
  project_code?: string | null;
};

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function HomeScreen({ navigation }: Props) {
  const { employee } = useAuth();
  const theme = useTheme();
  const { colors, radius, font } = theme;
  const insets = useSafeAreaInsets();

  const {
    site, siteLoading, siteError, refreshSite, refreshHistory,
    fix, gpsStatus, geo,
    shift, todayWorkedHours, hourlyRate,
    attendanceSummary,
    history,
    permissions, refreshPermissions,
    punch,
    trackingMode,
    socket,
    upgradeTracking,
    trackingWarning, dismissTrackingWarning,
  } = useShift();

  const { shiftElapsedSeconds, estimatedDailyPay } = useShiftTimer();
  const [refreshing, setRefreshing] = React.useState(false);
  const [tasks, setTasks] = React.useState<DailyTask[]>([]);
  const [tasksLoading, setTasksLoading] = React.useState(true);
  const [taskBusyId, setTaskBusyId] = React.useState<number | null>(null);
  const [taskError, setTaskError] = React.useState<string | null>(null);
  const [holidays, setHolidays] = React.useState<{ id: number; name: string; date: string; is_optional: boolean }[]>([]);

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
      const payload = await apiGet<{ tasks?: DailyTask[] }>('/api/employee/daily-tasks', { timeoutMs: 15_000 });
      setTasks(Array.isArray(payload?.tasks) ? payload.tasks : []);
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
    const next: DailyTask['status'] = task.status === 'completed' ? 'pending' : 'completed';
    setTaskError(null);
    setTaskBusyId(task.id);
    setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: next } : t)));
    try {
      const payload = await apiPut<{ task?: DailyTask }>('/api/employee/daily-tasks', { id: task.id, status: next });
      if (payload?.task) {
        setTasks((prev) => prev.map((t) => (t.id === task.id ? (payload.task as DailyTask) : t)));
      }
    } catch {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, status: task.status } : t)));
      setTaskError('Could not update task. Try again.');
    } finally {
      setTaskBusyId(null);
    }
  }, []);

  const today = todayKey();
  const visibleTasks = tasks.filter((t) => t.task_date === today || (t.task_date < today && t.status !== 'completed'));

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refreshSite(true), refreshHistory(), loadTasks(), loadHolidays()]);
    setRefreshing(false);
  }, [refreshSite, refreshHistory, loadTasks]);

  const initials = employee?.name
    ? employee.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()
    : '?';

  const socketStateColor = {
    connected: colors.success,
    connecting: colors.warning,
    reconnecting: colors.warning,
    disconnected: colors.danger,
  }[socket.state] ?? colors.textFaint;

  return (
    <Screen edges={['left', 'right']} noPad>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100 + insets.bottom, paddingTop: insets.top + 8 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
      >
        {/* ── Header ── */}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 16, gap: 12 }}>
          <View
            style={{
              width: 46,
              height: 46,
              borderRadius: 23,
              backgroundColor: colors.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 2,
              borderColor: colors.primary + '50',
            }}
          >
            <Text style={{ fontSize: font.base, fontWeight: '800', color: colors.primary }}>
              {initials}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: font.base, color: colors.textMuted }}>
              {getGreeting()},
            </Text>
            <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.text }} numberOfLines={1}>
              {employee?.name ?? '—'}
            </Text>
          </View>
          {/* Connection pill */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: colors.surfaceAlt,
              borderRadius: radius.pill,
              paddingHorizontal: 9,
              paddingVertical: 5,
              borderWidth: 1,
              borderColor: colors.border,
              flexShrink: 0,
            }}
          >
            <LiveDot color={socketStateColor} size={7} active={socket.state === 'connected'} />
            <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>
              {socket.state === 'connected' ? 'Live' : socket.state === 'connecting' ? 'Connecting' : 'Cloud'}
            </Text>
          </View>
        </View>

        {/* ── Geo banners ── */}
        {geo.mocked && (
          <View style={{ marginBottom: 10 }}>
            <StatusBanner
              tone="danger"
              icon="warning"
              title="Mock GPS Detected"
              subtitle="Disable mock location apps to continue."
            />
          </View>
        )}

        {fix && !geo.accuracyOk && !geo.mocked && !isWeb && (
          <View style={{ marginBottom: 10 }}>
            <StatusBanner
              tone="warning"
              icon="locate-outline"
              title="Weak GPS Signal"
              subtitle="Move to open sky for better accuracy."
            />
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
                    ? 'Allowed until 2:30 PM. Return to the zone to punch.'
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

        {/* ── GPS Permission denied card ── */}
        {gpsStatus === 'denied' && (
          <Card tone="warning" style={{ marginBottom: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name="location-outline" size={20} color={colors.warning} />
              <Text style={{ flex: 1, fontSize: font.base, fontWeight: '600', color: colors.warningText }}>
                Location access required
              </Text>
            </View>
            <Text style={{ fontSize: font.sm, color: colors.warningText, lineHeight: 20 }}>
              VeFixx needs your location to verify you are on-site before clocking in or out.
            </Text>
            <Button
              label="Allow Location Access"
              variant="warning" size="sm"
              icon="location-outline"
              onPress={refreshPermissions}
            />
          </Card>
        )}

        {/* ── Active Shift Card ── */}
        <Card style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 10 }}>
            {shift ? (
              <LiveDot color={colors.success} size={9} active />
            ) : (
              <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.textFaint }} />
            )}
            <Text style={{ flex: 1, fontSize: font.base, fontWeight: '700', color: shift ? colors.success : colors.textMuted }}>
              {shift ? 'Shift Active' : 'Not Clocked In'}
            </Text>
            {shift && (
              <View
                style={{
                  backgroundColor: colors.successSoft,
                  borderRadius: radius.pill,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderWidth: 1,
                  borderColor: colors.success + '40',
                }}
              >
                <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.success }}>
                  Since {formatTime(shift.punchInAt)}
                </Text>
              </View>
            )}
          </View>

          {/* Timer */}
          <View style={{ alignItems: 'center', paddingVertical: 16 }}>
            {shift ? (
              <>
                <Text
                  testID="shift-timer"
                  style={{
                    fontSize: 52,
                    fontWeight: '800',
                    color: colors.text,
                    letterSpacing: -2,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {formatDuration(shiftElapsedSeconds)}
                </Text>
                <Text style={{ fontSize: font.sm, color: colors.textFaint, marginTop: 4 }}>
                  {site?.name ?? 'On site'}
                </Text>
              </>
            ) : (
              <View style={{ alignItems: 'center', gap: 8 }}>
                <View
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 32,
                    backgroundColor: colors.surfaceAlt,
                    borderWidth: 1,
                    borderColor: colors.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderStyle: 'dashed',
                  }}
                >
                  <Ionicons name="time-outline" size={28} color={colors.textFaint} />
                </View>
                <Text style={{ fontSize: font.sm, color: colors.textFaint }}>
                  Clock in to start tracking
                </Text>
              </View>
            )}
          </View>

          {/* Stats row */}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <StatTile
              flex={1}
              label="Today"
              value={`${todayWorkedHours.toFixed(1)}h`}
              icon="time-outline"
              tone="primary"
            />
            <StatTile
              flex={1}
              label="Rate"
              value={formatCurrency(hourlyRate)}
              icon="cash-outline"
              tone="success"
            />
            <StatTile
              flex={1}
              label="Est. Pay"
              value={formatCurrency(estimatedDailyPay)}
              icon="wallet-outline"
              tone="info"
            />
          </View>
        </Card>

        {/* ── Daily Tasks Card ── */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel label="Today's Tasks" />
          {tasksLoading && !tasks.length ? (
            <View style={{ gap: 8 }}>
              <Skeleton height={52} />
              <Skeleton height={52} />
            </View>
          ) : visibleTasks.length === 0 ? (
            <Text style={{ fontSize: font.sm, color: colors.textFaint }}>No tasks assigned for today.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {visibleTasks.map((task) => {
                const done = task.status === 'completed';
                const busy = taskBusyId === task.id;
                return (
                  <TouchableOpacity
                    key={task.id}
                    activeOpacity={0.7}
                    disabled={busy}
                    onPress={() => toggleTask(task)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'flex-start',
                      gap: 10,
                      backgroundColor: colors.surfaceAlt,
                      borderRadius: radius.md,
                      padding: 10,
                      borderWidth: 1,
                      borderColor: colors.border,
                      opacity: busy ? 0.6 : 1,
                    }}
                  >
                    <Ionicons
                      name={done ? 'checkbox' : 'square-outline'}
                      size={20}
                      color={done ? colors.success : colors.textFaint}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={{
                          fontSize: font.sm,
                          fontWeight: '600',
                          color: done ? colors.textMuted : colors.text,
                          textDecorationLine: done ? 'line-through' : 'none',
                        }}
                      >
                        {task.title}
                      </Text>
                      {task.description ? (
                        <Text style={{ fontSize: font.xs, color: colors.textMuted }} numberOfLines={2}>
                          {task.description}
                        </Text>
                      ) : null}
                      <Text style={{ fontSize: font.xs, color: colors.textFaint }}>
                        {task.project_name ? `${task.project_name} · ` : ''}
                        {task.task_date === today ? 'Today' : task.task_date}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
          {taskError ? (
            <Text style={{ fontSize: font.xs, color: colors.danger, marginTop: 8 }}>{taskError}</Text>
          ) : null}
        </Card>

        {/* ── Office Hours ── */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel label="Office Hours (IST)" />
          <View style={{ gap: 6 }}>
            <Text style={{ fontSize: font.sm, color: colors.text }}>Punch in: 10:00 AM (late after 10:20 AM)</Text>
            <Text style={{ fontSize: font.sm, color: colors.text }}>Lunch: 1:45 PM – 2:30 PM</Text>
            <Text style={{ fontSize: font.sm, color: colors.text }}>Punch out: 7:00 PM (overtime after 7:30 PM)</Text>
            <Text style={{ fontSize: font.sm, color: colors.text }}>Working days: Monday – Saturday</Text>
          </View>
        </Card>

        {/* ── Late & Overtime (this month) ── */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel label="Late & Overtime (This Month)" />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <StatTile
              flex={1}
              label="Late days"
              value={String(attendanceSummary?.lateCount ?? 0)}
              icon="alarm-outline"
              tone="warning"
            />
            <StatTile
              flex={1}
              label="Overtime days"
              value={String(attendanceSummary?.overtimeCount ?? 0)}
              icon="hourglass-outline"
              tone="success"
            />
          </View>
          {attendanceSummary && (attendanceSummary.lateMinutes > 0 || attendanceSummary.overtimeMinutes > 0) ? (
            <Text style={{ fontSize: font.xs, color: colors.textMuted, marginTop: 8 }}>
              {attendanceSummary.lateMinutes > 0 ? `Late by ${attendanceSummary.lateMinutes} min this month` : ''}
              {attendanceSummary.lateMinutes > 0 && attendanceSummary.overtimeMinutes > 0 ? ' · ' : ''}
              {attendanceSummary.overtimeMinutes > 0 ? `Overtime ${attendanceSummary.overtimeMinutes} min this month` : ''}
            </Text>
          ) : null}
        </Card>

        {/* ── Upcoming Holidays ── */}
        {holidays.length > 0 && (
          <Card style={{ marginBottom: 14 }}>
            <SectionLabel label="Upcoming Holidays" />
            <View style={{ gap: 8 }}>
              {holidays.map((h) => (
                <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Ionicons name="calendar-outline" size={18} color={colors.primary} />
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

        {/* ── Site / Map Card ── */}
        {siteLoading ? (
          <SkeletonCard lines={4} />
        ) : site ? (
          <Card style={{ marginBottom: 14 }}>
            <SectionLabel label="Site Location" />

            {/* Site info */}
            <View
              style={{
                backgroundColor: colors.surfaceAlt,
                borderRadius: radius.lg,
                padding: 12,
                marginBottom: 14,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                <View
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: radius.sm,
                    backgroundColor: colors.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="business-outline" size={16} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.text }} numberOfLines={2}>
                    {site.name}
                  </Text>
                  {site.address && (
                    <Text style={{ fontSize: font.xs, color: colors.textMuted }} numberOfLines={2}>
                      {site.address}
                    </Text>
                  )}
                </View>
              </View>
            </View>

            {/* Radar */}
            <View style={{ alignItems: 'center', marginBottom: 14 }}>
              <SiteRadar
                site={site}
                fix={fix}
                distance={geo.distance}
                inside={geo.inside}
                size={200}
              />
            </View>

            {/* Info rows */}
            <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }}>
              <InfoRow
                label="Distance to centre"
                value={geo.distance !== null ? formatDistance(geo.distance) : '—'}
                icon="navigate-outline"
                tone={geo.inside ? 'success' : geo.distance !== null ? (geo.lunchBreak ? 'warning' : 'danger') : 'default'}
              />
              <InfoRow
                label="Allowed radius"
                value={formatDistance(site.allowedRadiusMeters)}
                icon="radio-button-on-outline"
                tone="primary"
              />
              <InfoRow
                label="GPS accuracy"
                value={formatAccuracy(fix?.accuracy ?? null)}
                icon="locate-outline"
                tone={geo.accuracyOk ? 'success' : 'warning'}
              />
              <InfoRow
                label="Signal source"
                value={isWeb ? 'Browser preview' : 'Device GPS'}
                icon="hardware-chip-outline"
              />
            </View>
          </Card>
        ) : null}

        {/* ── Punch Button ── */}
        <View style={{ marginBottom: 14 }}>
          <PunchButton
            mode={shift ? 'out' : 'in'}
            enabled={geo.canPunch}
            loading={punch.loading}
            reason={geo.blockReason}
            onPress={() => navigation.navigate('Selfie', { mode: shift ? 'out' : 'in' })}
          />
        </View>

        {/* ── Tracking banner ── */}
        {trackingWarning && (
          <Card tone="warning" style={{ marginBottom: 14, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="warning-outline" size={16} color={colors.warning} />
              <Text style={{ flex: 1, fontSize: font.sm, color: colors.warningText }}>
                {trackingWarning}
              </Text>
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

        {/* ── Live tracking diagnostics ── */}
        {shift && (
          <Card tone="alt" style={{ gap: 10 }}>
            <SectionLabel label="Live Tracking" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: socketStateColor + '15',
                  borderRadius: radius.pill,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderWidth: 1,
                  borderColor: socketStateColor + '40',
                }}
              >
                <LiveDot color={socketStateColor} size={7} active={socket.state === 'connected'} />
                <Text style={{ fontSize: font.xs, fontWeight: '600', color: socketStateColor }}>
                  {socket.state}
                </Text>
              </View>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  backgroundColor: colors.surfaceElevated,
                  borderRadius: radius.pill,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Ionicons name="hardware-chip-outline" size={12} color={colors.textFaint} />
                <Text style={{ fontSize: font.xs, color: colors.textMuted }}>
                  {trackingMode === 'background' ? 'Background' : trackingMode === 'foreground' ? 'Foreground' : 'None'}
                </Text>
              </View>
              {socket.lastEmitAt && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 5,
                    backgroundColor: colors.surfaceElevated,
                    borderRadius: radius.pill,
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <Ionicons name="time-outline" size={12} color={colors.textFaint} />
                  <Text style={{ fontSize: font.xs, color: colors.textMuted }}>
                    Last ping {formatRelativeAgo(socket.lastEmitAt)}
                  </Text>
                </View>
              )}
            </View>
          </Card>
        )}
      </ScrollView>
    </Screen>
  );
}
