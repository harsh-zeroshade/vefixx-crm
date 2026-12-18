import React, { useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShift } from '../context/ShiftContext';
import { formatCurrency, formatDate, formatHours, formatTime, toLocalDateKey } from '../lib/format';
import { CONTENT_MAX_WIDTH, useTheme } from '../theme';
import type { AttendanceRecord } from '../types';
import Card from '../components/Card';
import StatTile, { SectionLabel } from '../components/StatTile';
import ErrorBanner from '../components/ErrorBanner';
import Button from '../components/Button';
import Skeleton from '../components/Skeleton';

export default function HistoryScreen() {
  const { history, historyLoading, historyError, refreshHistory } = useShift();
  const theme = useTheme();
  const { colors, radius, font } = theme;
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshHistory();
    setRefreshing(false);
  };

  const stats = useMemo(() => {
    const today = toLocalDateKey(new Date());
    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 86400000);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    let weekHours = 0;
    let monthPay = 0;
    let totalHours = 0;
    let totalPay = 0;
    let daysPresent = 0;
    const daysSeen = new Set<string>();

    for (const r of history) {
      if (r.status !== 'completed') continue;
      totalHours += r.totalHours;
      totalPay += r.earnedSalary;
      const rDate = new Date(r.punchInAt);
      if (rDate >= oneWeekAgo) weekHours += r.totalHours;
      if (rDate >= startOfMonth) monthPay += r.earnedSalary;
      if (!daysSeen.has(r.date)) { daysSeen.add(r.date); daysPresent++; }
    }

    return { weekHours, monthPay, totalHours, totalPay, daysPresent };
  }, [history]);

  const renderItem = ({ item }: { item: AttendanceRecord }) => {
    const isActive = item.status === 'active';
    const d = new Date(item.punchInAt);
    const dayNum = d.getDate().toString().padStart(2, '0');
    const monthStr = d.toLocaleString('en-IN', { month: 'short' }).toUpperCase();

    return (
      <Card style={{ marginHorizontal: 16, marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          {/* Date badge */}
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

          {/* Details */}
          <View style={{ flex: 1, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ flex: 1, fontSize: font.base, fontWeight: '700', color: colors.text }} numberOfLines={1}>
                {item.siteName ?? 'Site'}
              </Text>
              {/* Status chip */}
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

            {/* Time range */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="enter-outline" size={13} color={colors.success} />
              <Text style={{ fontSize: font.sm, color: colors.textMuted }}>
                {formatTime(item.punchInAt)}
              </Text>
              {item.punchOutAt && (
                <>
                  <Text style={{ color: colors.textFaint }}>→</Text>
                  <Ionicons name="exit-outline" size={13} color={colors.danger} />
                  <Text style={{ fontSize: font.sm, color: colors.textMuted }}>
                    {formatTime(item.punchOutAt)}
                  </Text>
                </>
              )}
            </View>

            {/* Hours + Pay */}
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

  const ListHeader = () => (
    <View style={{ paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: 8 }}>
      {/* Page title */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="calendar" size={20} color={colors.primary} />
        </View>
        <View>
          <Text style={{ fontSize: font.xxl, fontWeight: '800', color: colors.text }}>Attendance</Text>
          <Text style={{ fontSize: font.sm, color: colors.textMuted }}>Your work history</Text>
        </View>
      </View>

      {/* Summary card */}
      <Card style={{ gap: 12, marginBottom: 16 }}>
        <SectionLabel label="Summary" />

        {historyLoading && !history.length ? (
          <View style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Skeleton height={64} style={{ flex: 1 }} />
              <Skeleton height={64} style={{ flex: 1 }} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Skeleton height={64} style={{ flex: 1 }} />
              <Skeleton height={64} style={{ flex: 1 }} />
            </View>
            <Skeleton height={64} />
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <StatTile flex={1} label="This Week" value={`${stats.weekHours.toFixed(1)} h`} icon="time-outline" tone="primary" />
              <StatTile flex={1} label="This Month" value={formatCurrency(stats.monthPay)} icon="wallet-outline" tone="success" />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <StatTile flex={1} label="Total Hours" value={`${stats.totalHours.toFixed(1)} h`} icon="hourglass-outline" tone="info" />
              <StatTile flex={1} label="Days Present" value={`${stats.daysPresent}`} icon="calendar-outline" />
            </View>
            <StatTile label="Total Earned" value={formatCurrency(stats.totalPay)} icon="cash-outline" tone="success" />
          </>
        )}
      </Card>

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

      {history.length > 0 && (
        <SectionLabel
          label={`Records (${history.length})`}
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
      )}
    </View>
  );

  const ListEmpty = () => (
    <View style={{ alignItems: 'center', paddingVertical: 48, gap: 14, paddingHorizontal: 24 }}>
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: colors.surfaceAlt,
          borderWidth: 2,
          borderColor: colors.border,
          borderStyle: 'dashed',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="calendar-outline" size={32} color={colors.textFaint} />
      </View>
      <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.text }}>
        No attendance records yet
      </Text>
      <Text style={{ fontSize: font.sm, color: colors.textMuted, textAlign: 'center', lineHeight: 20 }}>
        Clock in from the home screen to start tracking your shifts and earnings.
      </Text>
      <Button
        label="Refresh"
        variant="secondary"
        size="sm"
        icon="refresh-outline"
        onPress={refreshHistory}
        loading={historyLoading}
      />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={historyLoading && !history.length ? [] : history}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        ListHeaderComponent={<ListHeader />}
        ListEmptyComponent={<ListEmpty />}
        showsVerticalScrollIndicator={false}
        style={{ width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        contentContainerStyle={{ paddingBottom: 100 + insets.bottom }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
          />
        }
      />
    </View>
  );
}
