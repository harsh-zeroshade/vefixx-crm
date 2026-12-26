import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useShift } from '../context/ShiftContext';
import { formatCurrency, formatTime, toLocalDateKey } from '../lib/format';
import { buildSalarySlipData, downloadSalarySlip, monthLabel, type SalarySlipData } from '../lib/salarySlip';
import { CONTENT_MAX_WIDTH, useTheme } from '../theme';
import type { AttendanceRecord } from '../types';
import Card from '../components/Card';
import StatTile, { InfoRow, SectionLabel } from '../components/StatTile';
import ErrorBanner from '../components/ErrorBanner';
import Button from '../components/Button';
import Skeleton from '../components/Skeleton';
import ScreenHeader from '../components/ScreenHeader';

type StatusFilter = 'all' | 'completed' | 'active';

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function currentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function HistoryScreen() {
  const { employee } = useAuth();
  const { history, historyLoading, historyError, refreshHistory, attendanceSummary, hourlyRate } = useShift();
  const theme = useTheme();
  const { colors, radius, font } = theme;
  const insets = useSafeAreaInsets();

  const [refreshing, setRefreshing] = useState(false);
  const [monthKey, setMonthKey] = useState(currentMonthKey());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [showCalendar, setShowCalendar] = useState(true);
  const [slip, setSlip] = useState<SalarySlipData | null>(null);
  const [slipBusy, setSlipBusy] = useState(false);
  const [slipMessage, setSlipMessage] = useState<string | null>(null);

  const today = toLocalDateKey(new Date());
  const thisMonth = currentMonthKey();

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshHistory();
    setRefreshing(false);
  };

  const monthRecords = useMemo(
    () => history.filter((r) => r.date.slice(0, 7) === monthKey),
    [history, monthKey]
  );

  const monthStats = useMemo(() => {
    let hours = 0;
    let pay = 0;
    const days = new Set<string>();
    for (const r of monthRecords) {
      if (r.status !== 'completed') continue;
      hours += r.totalHours;
      pay += r.earnedSalary;
      days.add(r.date);
    }
    return { hours, pay, daysPresent: days.size };
  }, [monthRecords]);

  const visibleRecords = useMemo(() => {
    return monthRecords.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (selectedDay && r.date !== selectedDay) return false;
      return true;
    });
  }, [monthRecords, statusFilter, selectedDay]);

  const dayStatus = useMemo(() => {
    const map = new Map<string, AttendanceRecord['status']>();
    for (const r of monthRecords) {
      if (map.get(r.date) !== 'active') map.set(r.date, r.status);
    }
    return map;
  }, [monthRecords]);

  const calendar = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const firstDay = new Date(y, m - 1, 1).getDay();
    const daysInMonth = new Date(y, m, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [monthKey]);

  const openSlip = () => {
    setSlipMessage(null);
    setSlip(buildSalarySlipData(employee, monthKey, history, attendanceSummary, hourlyRate));
  };

  const downloadSlip = async () => {
    if (!slip) return;
    setSlipBusy(true);
    setSlipMessage(null);
    try {
      const result = await downloadSalarySlip(slip);
      setSlipMessage(
        result === 'opened'
          ? 'Salary slip opened. Use Print → Save as PDF to download it.'
          : 'PDF ready. Choose where to save or share it.'
      );
    } catch (error: any) {
      setSlipMessage(error?.message ?? 'Could not download the salary slip. Try again.');
    } finally {
      setSlipBusy(false);
    }
  };

  const renderRecord = (item: AttendanceRecord) => {
    const isActive = item.status === 'active';
    const d = new Date(item.punchInAt);
    const dayNum = d.getDate().toString().padStart(2, '0');
    const monthStr = d.toLocaleString('en-IN', { month: 'short' }).toUpperCase();
    return (
      <Card key={item.id} style={{ marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <View
            style={{
              width: 52,
              alignItems: 'center',
              backgroundColor: isActive ? colors.successSoft : colors.primarySoft,
              borderRadius: radius.lg,
              paddingVertical: 8,
              borderWidth: 1,
              borderColor: isActive ? colors.success + '40' : colors.primary + '30',
            }}
          >
            <Text style={{ fontSize: 22, fontWeight: '800', color: isActive ? colors.success : colors.primary, lineHeight: 26 }}>
              {dayNum}
            </Text>
            <Text style={{ fontSize: 10, fontWeight: '700', color: isActive ? colors.success : colors.primary, letterSpacing: 0.5 }}>
              {monthStr}
            </Text>
          </View>

          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, fontSize: font.base, fontWeight: '700', color: colors.text }} numberOfLines={1}>
                {item.siteName ?? 'Site'}
              </Text>
              <View
                style={{
                  backgroundColor: isActive ? colors.successSoft : colors.surfaceAlt,
                  borderRadius: radius.pill,
                  paddingHorizontal: 8,
                  paddingVertical: 3,
                  borderWidth: 1,
                  borderColor: isActive ? colors.success + '40' : colors.border,
                }}
              >
                <Text style={{ fontSize: font.xs, fontWeight: '700', color: isActive ? colors.success : colors.textMuted }}>
                  {isActive ? '● ACTIVE' : 'DONE'}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="enter-outline" size={13} color={colors.success} />
              <Text style={{ fontSize: font.sm, color: colors.textMuted }}>{formatTime(item.punchInAt)}</Text>
              {item.punchOutAt && (
                <>
                  <Text style={{ color: colors.textFaint }}>→</Text>
                  <Ionicons name="exit-outline" size={13} color={colors.danger} />
                  <Text style={{ fontSize: font.sm, color: colors.textMuted }}>{formatTime(item.punchOutAt)}</Text>
                </>
              )}
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  backgroundColor: colors.surfaceAlt,
                  borderRadius: radius.sm,
                  paddingHorizontal: 8,
                  paddingVertical: 4,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Ionicons name="time-outline" size={12} color={colors.textFaint} />
                <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>
                  {item.totalHours.toFixed(2)} h
                </Text>
              </View>
              {item.earnedSalary > 0 && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    backgroundColor: colors.successSoft,
                    borderRadius: radius.sm,
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderWidth: 1,
                    borderColor: colors.success + '30',
                  }}
                >
                  <Ionicons name="wallet-outline" size={12} color={colors.success} />
                  <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.success }}>
                    {formatCurrency(item.earnedSalary)}
                  </Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </Card>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: 110 + insets.bottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <ScreenHeader
          icon="calendar"
          title="Attendance history"
          subtitle="Logs, calendar and payroll in one place."
          right={
            <Button
              label="Refresh"
              variant="ghost"
              size="xs"
              icon="refresh-outline"
              onPress={refreshHistory}
              loading={historyLoading}
            />
          }
        />

        {historyError && (
          <View style={{ marginBottom: 12 }}>
            <ErrorBanner
              title="Failed to load history"
              hint={historyError.backendMessage ?? historyError.message}
              code={historyError.code}
              onRetry={refreshHistory}
            />
          </View>
        )}

        {/* Month summary + salary slip */}
        <Card style={{ marginBottom: 14, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <TouchableOpacity
              onPress={() => {
                setMonthKey(shiftMonth(monthKey, -1));
                setSelectedDay(null);
              }}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: colors.surfaceAlt,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="chevron-back" size={18} color={colors.textMuted} />
            </TouchableOpacity>
            <View style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.textFaint, letterSpacing: 0.8, textTransform: 'uppercase' }}>
                Monthly Summary
              </Text>
              <Text style={{ fontSize: font.lg, fontWeight: '800', color: colors.text }}>{monthLabel(monthKey)}</Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                if (monthKey < thisMonth) {
                  setMonthKey(shiftMonth(monthKey, 1));
                  setSelectedDay(null);
                }
              }}
              disabled={monthKey >= thisMonth}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: colors.surfaceAlt,
                borderWidth: 1,
                borderColor: colors.border,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: monthKey >= thisMonth ? 0.35 : 1,
              }}
            >
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {historyLoading && !history.length ? (
            <View style={{ gap: 8 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Skeleton height={62} style={{ flex: 1 }} />
                <Skeleton height={62} style={{ flex: 1 }} />
              </View>
              <Skeleton height={62} />
            </View>
          ) : (
            <>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <StatTile flex={1} label="Days present" value={String(monthStats.daysPresent)} icon="calendar-outline" tone="primary" />
                <StatTile flex={1} label="Hours" value={`${monthStats.hours.toFixed(1)} h`} icon="time-outline" tone="info" />
              </View>
              <StatTile
                label="Salary earned"
                value={formatCurrency(monthStats.pay)}
                icon="cash-outline"
                tone="success"
                hint={monthKey === thisMonth && attendanceSummary ? `Late ${attendanceSummary.lateCount} · Overtime ${attendanceSummary.overtimeCount}` : undefined}
              />
              <Button
                label="Salary Slip & Download"
                variant="primary"
                size="md"
                icon="document-text-outline"
                fullWidth
                onPress={openSlip}
              />
            </>
          )}
        </Card>

        {/* Calendar */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel
            label="Attendance Calendar"
            right={
              <Button
                label={showCalendar ? 'Hide' : 'Show'}
                variant="ghost"
                size="xs"
                icon={showCalendar ? 'chevron-up' : 'chevron-down'}
                onPress={() => setShowCalendar((v) => !v)}
              />
            }
          />
          {showCalendar && (
            <>
              <View style={{ flexDirection: 'row', marginBottom: 4 }}>
                {WEEKDAYS.map((w, i) => (
                  <Text
                    key={`${w}-${i}`}
                    style={{ flex: 1, textAlign: 'center', fontSize: font.xs, fontWeight: '700', color: colors.textFaint }}
                  >
                    {w}
                  </Text>
                ))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {calendar.map((dateKey, idx) => {
                  if (!dateKey) return <View key={`e-${idx}`} style={{ width: `${100 / 7}%`, height: 40 }} />;
                  const dayNum = Number(dateKey.slice(8, 10));
                  const status = dayStatus.get(dateKey);
                  const isSelected = selectedDay === dateKey;
                  const isToday = dateKey === today;
                  return (
                    <TouchableOpacity
                      key={dateKey}
                      activeOpacity={0.7}
                      onPress={() => setSelectedDay(isSelected ? null : dateKey)}
                      style={{
                        width: `${100 / 7}%`,
                        height: 40,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <View
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isSelected
                            ? colors.primary
                            : status
                              ? status === 'active'
                                ? colors.successSoft
                                : colors.primarySoft
                              : 'transparent',
                          borderWidth: isToday && !isSelected ? 1 : 0,
                          borderColor: colors.primary + '70',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: font.sm,
                            fontWeight: status || isSelected || isToday ? '800' : '500',
                            color: isSelected
                              ? '#FFFFFF'
                              : status === 'active'
                                ? colors.success
                                : status
                                  ? colors.primary
                                  : isToday
                                    ? colors.text
                                    : colors.textMuted,
                          }}
                        >
                          {dayNum}
                        </Text>
                      </View>
                      <View
                        style={{
                          width: 4,
                          height: 4,
                          borderRadius: 2,
                          marginTop: 1,
                          backgroundColor: status
                            ? status === 'active'
                              ? colors.success
                              : colors.primary
                            : 'transparent',
                        }}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
              {selectedDay && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    marginTop: 10,
                    backgroundColor: colors.primarySoft,
                    borderRadius: radius.md,
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                    borderWidth: 1,
                    borderColor: colors.primary + '30',
                  }}
                >
                  <Ionicons name="funnel-outline" size={14} color={colors.primary} />
                  <Text style={{ flex: 1, fontSize: font.sm, fontWeight: '600', color: colors.primary }}>
                    Showing {selectedDay}
                  </Text>
                  <TouchableOpacity onPress={() => setSelectedDay(null)}>
                    <Ionicons name="close-circle" size={18} color={colors.primary} />
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}
        </Card>

        {/* Filters + records */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <Text style={{ fontSize: font.sm, fontWeight: '800', color: colors.textMuted, letterSpacing: 0.5, textTransform: 'uppercase' }}>
            Records ({visibleRecords.length})
          </Text>
          <View style={{ flex: 1 }} />
          {(['all', 'completed', 'active'] as StatusFilter[]).map((f) => {
            const active = statusFilter === f;
            return (
              <Pressable
                key={f}
                onPress={() => setStatusFilter(f)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: radius.pill,
                  backgroundColor: active ? colors.primary : colors.surfaceAlt,
                  borderWidth: 1,
                  borderColor: active ? colors.primary : colors.border,
                }}
              >
                <Text style={{ fontSize: font.xs, fontWeight: '700', color: active ? '#FFFFFF' : colors.textMuted }}>
                  {f === 'all' ? 'All' : f === 'completed' ? 'Done' : 'Active'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {historyLoading && !history.length ? (
          <View style={{ gap: 10 }}>
            <Skeleton height={96} />
            <Skeleton height={96} />
          </View>
        ) : visibleRecords.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: 40, gap: 12 }}>
            <View
              style={{
                width: 68,
                height: 68,
                borderRadius: 34,
                backgroundColor: colors.surfaceAlt,
                borderWidth: 2,
                borderColor: colors.border,
                borderStyle: 'dashed',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="calendar-outline" size={30} color={colors.textFaint} />
            </View>
            <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.text }}>
              No records for this selection
            </Text>
            <Text style={{ fontSize: font.sm, color: colors.textMuted, textAlign: 'center', lineHeight: 20, paddingHorizontal: 24 }}>
              Pick another month or clear the day filter. Clock in from the Shift tab to add records.
            </Text>
            {(selectedDay || statusFilter !== 'all') && (
              <Button
                label="Clear filters"
                variant="secondary"
                size="sm"
                icon="close-outline"
                onPress={() => {
                  setSelectedDay(null);
                  setStatusFilter('all');
                }}
              />
            )}
          </View>
        ) : (
          visibleRecords.map(renderRecord)
        )}
      </ScrollView>

      {/* Salary slip modal */}
      <Modal visible={Boolean(slip)} animationType="slide" transparent onRequestClose={() => setSlip(null)}>
        <View style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.xxl,
              borderTopRightRadius: radius.xxl,
              padding: 20,
              paddingBottom: insets.bottom + 20,
              borderWidth: 1,
              borderColor: colors.border,
              maxHeight: '88%',
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
              <View
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: colors.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 10,
                }}
              >
                <Ionicons name="document-text" size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: font.lg, fontWeight: '800', color: colors.text }}>Salary Slip</Text>
                <Text style={{ fontSize: font.sm, color: colors.textMuted }}>{slip ? slip.monthLabel : ''}</Text>
              </View>
              <TouchableOpacity onPress={() => setSlip(null)} accessibilityLabel="Close salary slip">
                <Ionicons name="close-circle" size={26} color={colors.textFaint} />
              </TouchableOpacity>
            </View>

            {slip && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View
                  style={{
                    backgroundColor: colors.primarySoft,
                    borderRadius: radius.lg,
                    padding: 14,
                    borderWidth: 1,
                    borderColor: colors.primary + '30',
                    marginBottom: 10,
                  }}
                >
                  <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.primary, letterSpacing: 0.8 }}>
                    SERA · BY VEFIXX
                  </Text>
                  <Text style={{ fontSize: font.lg, fontWeight: '800', color: colors.text, marginTop: 2 }}>
                    {slip.employeeName}
                  </Text>
                  <Text style={{ fontSize: font.sm, color: colors.textMuted }}>
                    {slip.employeeCode} · {slip.designation}
                  </Text>
                </View>

                <InfoRow label="Days present" value={String(slip.daysPresent)} icon="calendar-outline" />
                <InfoRow label="Total hours worked" value={`${slip.totalHours.toFixed(2)} h`} icon="time-outline" />
                <InfoRow label="Hourly rate" value={formatCurrency(slip.hourlyRate)} icon="cash-outline" />
                <InfoRow
                  label="Late days"
                  value={`${slip.lateCount}${slip.lateMinutes > 0 ? ` · ${slip.lateMinutes} min` : ''}`}
                  icon="alarm-outline"
                  tone="warning"
                />
                <InfoRow
                  label="Overtime days"
                  value={`${slip.overtimeCount}${slip.overtimeMinutes > 0 ? ` · ${slip.overtimeMinutes} min` : ''}`}
                  icon="hourglass-outline"
                  tone="success"
                />

                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: colors.successSoft,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: colors.success + '40',
                    padding: 14,
                    marginTop: 10,
                    marginBottom: 12,
                  }}
                >
                  <Text style={{ fontSize: font.sm, fontWeight: '800', color: colors.successText, letterSpacing: 0.4 }}>
                    NET SALARY EARNED
                  </Text>
                  <Text style={{ fontSize: font.xl, fontWeight: '800', color: colors.success }}>
                    {formatCurrency(slip.earnedSalary)}
                  </Text>
                </View>

                {slipMessage ? (
                  <Text style={{ fontSize: font.xs, color: colors.textMuted, marginBottom: 8, textAlign: 'center' }}>
                    {slipMessage}
                  </Text>
                ) : null}

                <Button
                  label="Download / Save PDF"
                  variant="primary"
                  size="lg"
                  icon="download-outline"
                  fullWidth
                  loading={slipBusy}
                  onPress={downloadSlip}
                />
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}
