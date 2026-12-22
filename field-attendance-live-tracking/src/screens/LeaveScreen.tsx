import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLeave, type ApplyLeaveInput } from '../context/LeaveContext';
import { CONTENT_MAX_WIDTH, useTheme } from '../theme';
import type { LeaveApplication, LeaveType } from '../types';
import { toLocalDateKey } from '../lib/format';
import Card from '../components/Card';
import Button from '../components/Button';
import ErrorBanner from '../components/ErrorBanner';
import Skeleton from '../components/Skeleton';

// ─── Helpers ─────────────────────────────────────────────────────────────────

const LEAVE_LABELS: Record<LeaveType, string> = {
  sick: 'Sick Leave',
  casual: 'Casual Leave',
  earned: 'Earned Leave',
  unpaid: 'Unpaid Leave',
  other: 'Other',
};

const LEAVE_ICONS: Record<LeaveType, keyof typeof Ionicons.glyphMap> = {
  sick: 'medkit-outline',
  casual: 'umbrella-outline',
  earned: 'star-outline',
  unpaid: 'wallet-outline',
  other: 'document-text-outline',
};

const STATUS_CONFIG = {
  pending: { label: 'Pending', tone: 'warning' as const, icon: 'time-outline' as const },
  approved: { label: 'Approved', tone: 'success' as const, icon: 'checkmark-circle-outline' as const },
  rejected: { label: 'Rejected', tone: 'danger' as const, icon: 'close-circle-outline' as const },
  cancelled: { label: 'Cancelled', tone: 'default' as const, icon: 'ban-outline' as const },
};

function formatDate(iso: string): string {
  try {
    return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function daysBetween(start: string, end: string): number {
  const diff =
    (new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86_400_000;
  return Math.max(1, Math.round(diff) + 1);
}

// ─── Date picker ─────────────────────────────────────────────────────────────

interface DateFieldProps {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  value: string;         // YYYY-MM-DD
  onChange: (v: string) => void;
  min?: string;
}

function DateField({ label, icon, value, onChange, min }: DateFieldProps) {
  const { colors, font, radius } = useTheme();

  return (
    <View style={{ flex: 1 }}>
      {/* Label */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8 }}>
        <Ionicons name={icon} size={13} color={colors.primary} />
        <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.primary, letterSpacing: 0.6, textTransform: 'uppercase' }}>
          {label}
        </Text>
      </View>

      {Platform.OS === 'web' ? (
        // Web: render the native date input directly, styled to match the app theme.
        // No overlay tricks — just a fully visible, clickable date picker.
        <View
          style={{
            height: 52,
            borderRadius: radius.lg,
            borderWidth: 1.5,
            borderColor: colors.border,
            backgroundColor: colors.surfaceAlt,
            overflow: 'hidden',
          }}
        >
          {/* @ts-ignore */}
          <style>{`
            .leave-date-input {
              width: 100%;
              height: 100%;
              background: transparent;
              border: none;
              outline: none;
              color: ${colors.text};
              font-size: ${font.base}px;
              font-weight: 600;
              padding: 0 14px;
              cursor: pointer;
              box-sizing: border-box;
              font-family: inherit;
            }
            .leave-date-input::-webkit-calendar-picker-indicator {
              filter: invert(0.6);
              cursor: pointer;
              padding: 4px;
            }
          `}</style>
          {/* @ts-ignore */}
          <input
            className="leave-date-input"
            type="date"
            value={value}
            min={min}
            onChange={(e: any) => onChange(e.target.value)}
          />
        </View>
      ) : (
        <TextInput
          value={value}
          onChangeText={(t) => {
            // Phones have no hyphen on the number pad, so build YYYY-MM-DD from digits.
            const d = t.replace(/\D/g, '').slice(0, 8);
            let out = d;
            if (d.length > 4) out = `${d.slice(0, 4)}-${d.slice(4)}`;
            if (d.length > 6) out = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
            onChange(out);
          }}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.textFaint}
          keyboardType="number-pad"
          maxLength={10}
          style={{
            height: 52,
            borderRadius: radius.lg,
            borderWidth: 1.5,
            borderColor: colors.border,
            backgroundColor: colors.surfaceAlt,
            color: colors.text,
            fontSize: font.base,
            fontWeight: '600',
            paddingHorizontal: 14,
          }}
        />
      )}
    </View>
  );
}

// ─── Section wrapper ──────────────────────────────────────────────────────────

function FormSection({ title, icon, children }: {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  children: React.ReactNode;
}) {
  const { colors, font, radius } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
        marginBottom: 12,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <View
          style={{
            width: 28, height: 28, borderRadius: 8,
            backgroundColor: colors.primarySoft,
            alignItems: 'center', justifyContent: 'center',
          }}
        >
          <Ionicons name={icon} size={14} color={colors.primary} />
        </View>
        <Text style={{ fontSize: font.sm, fontWeight: '800', color: colors.text, letterSpacing: 0.3 }}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

// ─── Apply Leave Modal ────────────────────────────────────────────────────────

interface ApplyModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

function ApplyModal({ visible, onClose, onSuccess }: ApplyModalProps) {
  const { colors, font, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { applyLeave, applyLoading, applyError, clearApplyError } = useLeave();

  const today = toLocalDateKey(new Date());

  const [leaveType, setLeaveType] = useState<LeaveType>('casual');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [reason, setReason] = useState('');
  const [reasonFocused, setReasonFocused] = useState(false);

  const totalDays = daysBetween(startDate, endDate);
  const isValidDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
  const datesValid = isValidDate(startDate) && isValidDate(endDate) && endDate >= startDate;

  const canSubmit =
    !applyLoading &&
    reason.trim().length >= 5 &&
    datesValid;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    clearApplyError();
    try {
      await applyLeave({ leaveType, startDate, endDate, reason: reason.trim() });
      setReason('');
      setStartDate(today);
      setEndDate(today);
      setLeaveType('casual');
      onSuccess();
    } catch {
      // error shown via applyError
    }
  };

  const handleClose = () => {
    clearApplyError();
    onClose();
  };

  // Leave type row colours
  const TYPE_COLOR: Record<LeaveType, { accent: string; soft: string }> = {
    sick:    { accent: colors.warning,  soft: colors.warningSoft },
    casual:  { accent: colors.primary,  soft: colors.primarySoft },
    earned:  { accent: colors.success,  soft: colors.successSoft },
    unpaid:  { accent: colors.textFaint, soft: colors.surfaceAlt },
    other:   { accent: colors.accent,   soft: colors.accentSoft },
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>

        {/* ── Header ── */}
        <View
          style={{
            paddingTop: insets.top + 18,
            paddingHorizontal: 20,
            paddingBottom: 18,
            backgroundColor: colors.surface,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: font.xxl, fontWeight: '800', color: colors.text }}>
                Apply for Leave
              </Text>
              <Text style={{ fontSize: font.sm, color: colors.textMuted, marginTop: 2 }}>
                Fill in the details below to submit a request
              </Text>
            </View>
            <Pressable
              onPress={handleClose}
              style={({ pressed }) => ({
                width: 38, height: 38, borderRadius: 19,
                backgroundColor: pressed ? colors.surfaceElevated : colors.surfaceAlt,
                alignItems: 'center', justifyContent: 'center',
                borderWidth: 1, borderColor: colors.border,
              })}
            >
              <Ionicons name="close" size={18} color={colors.textMuted} />
            </Pressable>
          </View>

          {/* Step indicators */}
          <View style={{ flexDirection: 'row', gap: 6, marginTop: 16 }}>
            {['Type', 'Duration', 'Reason'].map((step, i) => (
              <View key={step} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <View
                  style={{
                    width: 20, height: 20, borderRadius: 10,
                    backgroundColor: colors.primary,
                    alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#fff' }}>{i + 1}</Text>
                </View>
                <Text style={{ fontSize: font.xs, fontWeight: '600', color: colors.textMuted }}>{step}</Text>
                {i < 2 && (
                  <View style={{ flex: 1, height: 1, backgroundColor: colors.border, marginHorizontal: 2 }} />
                )}
              </View>
            ))}
          </View>
        </View>

        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {applyError && (
            <View style={{ marginBottom: 12 }}>
              <ErrorBanner
                title="Could not submit leave"
                hint={applyError.backendMessage ?? applyError.message}
                code={applyError.code}
                onRetry={handleSubmit}
              />
            </View>
          )}

          {/* ── Step 1: Leave Type ── */}
          <FormSection title="Leave Type" icon="list-outline">
            <View style={{ gap: 8 }}>
              {(Object.keys(LEAVE_LABELS) as LeaveType[]).map((type) => {
                const selected = leaveType === type;
                const { accent, soft } = TYPE_COLOR[type];
                return (
                  <Pressable
                    key={type}
                    onPress={() => setLeaveType(type)}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      borderRadius: radius.lg,
                      borderWidth: 1.5,
                      borderColor: selected ? accent : colors.border,
                      backgroundColor: selected ? soft : (pressed ? colors.surfaceAlt : colors.surfaceAlt),
                    })}
                  >
                    <View
                      style={{
                        width: 34, height: 34, borderRadius: 10,
                        backgroundColor: selected ? accent + '25' : colors.surfaceElevated,
                        alignItems: 'center', justifyContent: 'center',
                        borderWidth: 1,
                        borderColor: selected ? accent + '40' : colors.border,
                      }}
                    >
                      <Ionicons name={LEAVE_ICONS[type]} size={16} color={selected ? accent : colors.textFaint} />
                    </View>
                    <Text
                      style={{
                        flex: 1,
                        fontSize: font.base,
                        fontWeight: selected ? '700' : '500',
                        color: selected ? accent : colors.textMuted,
                      }}
                    >
                      {LEAVE_LABELS[type]}
                    </Text>
                    {selected && (
                      <View
                        style={{
                          width: 20, height: 20, borderRadius: 10,
                          backgroundColor: accent,
                          alignItems: 'center', justifyContent: 'center',
                        }}
                      >
                        <Ionicons name="checkmark" size={12} color="#fff" />
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </FormSection>

          {/* ── Step 2: Duration ── */}
          <FormSection title="Duration" icon="calendar-outline">
            <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
              <DateField
                label="From"
                icon="enter-outline"
                value={startDate}
                min={today}
                onChange={(v) => {
                  setStartDate(v);
                  if (v > endDate) setEndDate(v);
                }}
              />
              <DateField
                label="To"
                icon="exit-outline"
                value={endDate}
                min={startDate}
                onChange={(v) => setEndDate(v)}
              />
            </View>

            {/* Duration summary bar */}
            {datesValid && (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  backgroundColor: colors.primarySoft,
                  borderRadius: radius.lg,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                  borderWidth: 1,
                  borderColor: colors.primary + '30',
                }}
              >
                <Ionicons name="time-outline" size={16} color={colors.primary} />
                <Text style={{ flex: 1, fontSize: font.sm, fontWeight: '600', color: colors.primary }}>
                  Total duration
                </Text>
                <View
                  style={{
                    backgroundColor: colors.primary,
                    borderRadius: radius.pill,
                    paddingHorizontal: 10,
                    paddingVertical: 3,
                  }}
                >
                  <Text style={{ fontSize: font.sm, fontWeight: '800', color: '#fff' }}>
                    {totalDays} {totalDays === 1 ? 'day' : 'days'}
                  </Text>
                </View>
              </View>
            )}
          </FormSection>

          {/* ── Step 3: Reason ── */}
          <FormSection title="Reason" icon="create-outline">
            <TextInput
              value={reason}
              onChangeText={setReason}
              onFocus={() => setReasonFocused(true)}
              onBlur={() => setReasonFocused(false)}
              placeholder="Briefly describe the reason for your leave request…"
              placeholderTextColor={colors.textFaint}
              multiline
              numberOfLines={4}
              maxLength={500}
              style={{
                borderWidth: 1.5,
                borderColor: reasonFocused
                  ? colors.primary
                  : reason.length > 0
                  ? colors.primary + '60'
                  : colors.border,
                borderRadius: radius.lg,
                backgroundColor: colors.surfaceAlt,
                color: colors.text,
                fontSize: font.base,
                lineHeight: 22,
                paddingHorizontal: 14,
                paddingTop: 12,
                paddingBottom: 12,
                minHeight: 110,
                textAlignVertical: 'top',
                marginBottom: 8,
              }}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {reason.length > 0 && reason.length < 5 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}>
                  <Ionicons name="alert-circle-outline" size={12} color={colors.warning} />
                  <Text style={{ fontSize: font.xs, color: colors.warning, fontWeight: '600' }}>
                    Minimum 5 characters required
                  </Text>
                </View>
              ) : (
                <View style={{ flex: 1 }} />
              )}
              <Text style={{ fontSize: font.xs, color: colors.textFaint }}>
                {reason.length} / 500
              </Text>
            </View>
          </FormSection>

          {/* ── Actions ── */}
          <View style={{ gap: 10, marginTop: 4 }}>
            <Button
              label="Submit Request"
              variant="primary"
              size="lg"
              icon="send-outline"
              fullWidth
              onPress={handleSubmit}
              disabled={!canSubmit}
              loading={applyLoading}
            />
            <Button
              label="Discard"
              variant="secondary"
              size="md"
              icon="close-outline"
              fullWidth
              onPress={handleClose}
              disabled={applyLoading}
            />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

// ─── Leave Card ───────────────────────────────────────────────────────────────

interface LeaveCardProps {
  item: LeaveApplication;
  onCancel: (id: string) => void;
  cancelling: string | null;
}

function LeaveCard({ item, onCancel, cancelling }: LeaveCardProps) {
  const { colors, font, radius } = useTheme();
  const cfg = STATUS_CONFIG[item.status];

  const toneColorMap = {
    warning: { bg: colors.warningSoft, border: colors.warning + '50', text: colors.warningText },
    success: { bg: colors.successSoft, border: colors.success + '50', text: colors.successText },
    danger: { bg: colors.dangerSoft, border: colors.danger + '50', text: colors.dangerText },
    default: { bg: colors.surfaceAlt, border: colors.border, text: colors.textMuted },
  }[cfg.tone];

  return (
    <Card style={{ marginHorizontal: 16, marginBottom: 10 }}>
      <View style={{ gap: 10 }}>
        {/* Top row: type + status */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              backgroundColor: colors.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: colors.primary + '30',
            }}
          >
            <Ionicons name={LEAVE_ICONS[item.leaveType]} size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.text }}>
              {LEAVE_LABELS[item.leaveType]}
            </Text>
            <Text style={{ fontSize: font.xs, color: colors.textFaint }}>
              Applied {new Date(item.appliedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </Text>
          </View>
          {/* Status badge */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: toneColorMap.bg,
              borderRadius: radius.pill,
              paddingHorizontal: 10,
              paddingVertical: 4,
              borderWidth: 1,
              borderColor: toneColorMap.border,
            }}
          >
            <Ionicons name={cfg.icon} size={12} color={toneColorMap.text} />
            <Text style={{ fontSize: font.xs, fontWeight: '700', color: toneColorMap.text }}>
              {cfg.label.toUpperCase()}
            </Text>
          </View>
        </View>

        {/* Date range + days */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: colors.surfaceAlt,
            borderRadius: radius.md,
            padding: 10,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <Ionicons name="calendar-outline" size={14} color={colors.textFaint} />
          <Text style={{ fontSize: font.sm, color: colors.textMuted, flex: 1 }}>
            {formatDate(item.startDate)}
            {item.startDate !== item.endDate && ` → ${formatDate(item.endDate)}`}
          </Text>
          <View
            style={{
              backgroundColor: colors.primarySoft,
              borderRadius: radius.pill,
              paddingHorizontal: 8,
              paddingVertical: 2,
            }}
          >
            <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.primary }}>
              {item.totalDays} day{item.totalDays !== 1 ? 's' : ''}
            </Text>
          </View>
        </View>

        {/* Reason */}
        {item.reason.trim().length > 0 && (
          <Text style={{ fontSize: font.sm, color: colors.textMuted, lineHeight: 18 }} numberOfLines={2}>
            <Text style={{ fontWeight: '700', color: colors.textMuted }}>Reason: </Text>
            {item.reason}
          </Text>
        )}

        {/* Reviewer note */}
        {item.reviewerNote && (
          <View
            style={{
              flexDirection: 'row',
              gap: 8,
              backgroundColor: item.status === 'rejected' ? colors.dangerSoft : colors.infoSoft,
              borderRadius: radius.md,
              padding: 10,
              borderLeftWidth: 3,
              borderLeftColor: item.status === 'rejected' ? colors.danger : colors.info,
            }}
          >
            <Ionicons
              name="chatbubble-outline"
              size={14}
              color={item.status === 'rejected' ? colors.danger : colors.info}
            />
            <Text
              style={{
                flex: 1,
                fontSize: font.sm,
                color: item.status === 'rejected' ? colors.dangerText : colors.text,
                lineHeight: 18,
              }}
            >
              {item.reviewerNote}
            </Text>
          </View>
        )}

        {/* Cancel button — only for pending leaves */}
        {item.status === 'pending' && (
          <Button
            label={cancelling === item.id ? 'Cancelling…' : 'Cancel Request'}
            variant="danger"
            size="sm"
            icon="close-circle-outline"
            onPress={() => onCancel(item.id)}
            loading={cancelling === item.id}
            disabled={cancelling !== null}
          />
        )}
      </View>
    </Card>
  );
}

// ─── Balance Card ─────────────────────────────────────────────────────────────

function BalanceCard() {
  const { colors, font, radius } = useTheme();
  const { balance, balanceLoading } = useLeave();

  if (balanceLoading && !balance) {
    return (
      <Card style={{ marginHorizontal: 16, marginBottom: 16 }}>
        <View style={{ gap: 8 }}>
          <Skeleton height={16} style={{ width: '40%' }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Skeleton height={56} style={{ flex: 1 }} />
            <Skeleton height={56} style={{ flex: 1 }} />
            <Skeleton height={56} style={{ flex: 1 }} />
          </View>
        </View>
      </Card>
    );
  }

  if (!balance) return null;

  const tiles: { label: string; value: number; color: string; bg: string }[] = [
    { label: 'Sick', value: balance.sick, color: colors.warning, bg: colors.warningSoft },
    { label: 'Casual', value: balance.casual, color: colors.primary, bg: colors.primarySoft },
    { label: 'Earned', value: balance.earned, color: colors.success, bg: colors.successSoft },
  ];

  return (
    <Card style={{ marginHorizontal: 16, marginBottom: 16 }}>
      <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textMuted, marginBottom: 10, letterSpacing: 0.5 }}>
        LEAVE BALANCE
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {tiles.map(({ label, value, color, bg }) => (
          <View
            key={label}
            style={{
              flex: 1,
              alignItems: 'center',
              backgroundColor: bg,
              borderRadius: radius.lg,
              paddingVertical: 12,
              borderWidth: 1,
              borderColor: color + '40',
            }}
          >
            <Text style={{ fontSize: 22, fontWeight: '800', color, lineHeight: 28 }}>
              {value}
            </Text>
            <Text style={{ fontSize: font.xs, fontWeight: '600', color, opacity: 0.8, marginTop: 2 }}>
              {label}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function LeaveScreen() {
  const { colors, font } = useTheme();
  const insets = useSafeAreaInsets();
  const { leaves, leavesLoading, leavesError, refreshLeaves, cancelLeave } = useLeave();

  const [refreshing, setRefreshing] = useState(false);
  const [applyVisible, setApplyVisible] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshLeaves();
    setRefreshing(false);
  };

  const handleApplySuccess = () => {
    setApplyVisible(false);
    void refreshLeaves();
  };

  const handleCancel = (id: string) => {
    Alert.alert(
      'Cancel Leave Request',
      'Are you sure you want to cancel this leave request?',
      [
        { text: 'No', style: 'cancel' },
        {
          text: 'Yes, Cancel',
          style: 'destructive',
          onPress: async () => {
            setCancelling(id);
            try {
              await cancelLeave(id);
            } catch (e: any) {
              Alert.alert('Error', e?.backendMessage ?? e?.message ?? 'Could not cancel the leave.');
            } finally {
              setCancelling(null);
            }
          },
        },
      ]
    );
  };

  const ListHeader = () => (
    <View style={{ paddingHorizontal: 16, paddingTop: insets.top + 12, paddingBottom: 8 }}>
      {/* Page title + apply button */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 }}>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="calendar-clear-outline" size={20} color={colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: font.xxl, fontWeight: '800', color: colors.text }}>Leave</Text>
          <Text style={{ fontSize: font.sm, color: colors.textMuted }}>Manage your leave requests</Text>
        </View>
        <Button
          label="Apply"
          variant="primary"
          size="sm"
          icon="add-outline"
          onPress={() => setApplyVisible(true)}
        />
      </View>

      {/* Balance */}
      <BalanceCard />

      {leavesError && (
        <View style={{ marginBottom: 12 }}>
          <ErrorBanner
            title="Failed to load leaves"
            hint={leavesError.backendMessage ?? leavesError.message}
            code={leavesError.code}
            onRetry={refreshLeaves}
          />
        </View>
      )}

      {leaves.length > 0 && (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
          <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textMuted, flex: 1, letterSpacing: 0.4 }}>
            MY REQUESTS ({leaves.length})
          </Text>
          <Button
            label="Refresh"
            variant="ghost"
            size="xs"
            icon="refresh-outline"
            onPress={refreshLeaves}
            loading={leavesLoading}
          />
        </View>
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
        <Ionicons name="calendar-clear-outline" size={32} color={colors.textFaint} />
      </View>
      <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.text }}>
        No leave requests yet
      </Text>
      <Text style={{ fontSize: font.sm, color: colors.textMuted, textAlign: 'center', lineHeight: 20 }}>
        Tap the "Apply" button to submit your first leave request.
      </Text>
      <Button
        label="Apply for Leave"
        variant="primary"
        size="sm"
        icon="add-outline"
        onPress={() => setApplyVisible(true)}
      />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={leavesLoading && !leaves.length ? [] : leaves}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <LeaveCard item={item} onCancel={handleCancel} cancelling={cancelling} />
        )}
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

      <ApplyModal
        visible={applyVisible}
        onClose={() => setApplyVisible(false)}
        onSuccess={handleApplySuccess}
      />
    </View>
  );
}
