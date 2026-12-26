import React, { useState } from 'react';
import {
  Linking,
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
import { useShift } from '../context/ShiftContext';
import { isWeb } from '../lib/runtimeConfig';
import { apiPut } from '../lib/apiClient';
import { CONTENT_MAX_WIDTH, useTheme } from '../theme';
import Card from '../components/Card';
import Button from '../components/Button';
import { InfoRow, SectionLabel } from '../components/StatTile';
import AppDialog from '../components/AppDialog';
import ScreenHeader from '../components/ScreenHeader';

const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const BANK_NAME_RE = /^[A-Za-z][A-Za-z .'-]{1,99}$/;

export default function ProfileScreen() {
  const { employee, logout, patchEmployee } = useAuth();
  const insets = useSafeAreaInsets();
  const { permissions, refreshPermissions, faceEnrolled } = useShift();
  const theme = useTheme();
  const { colors, radius, font } = theme;

  const [logoutDialogVisible, setLogoutDialogVisible] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Bank details editor
  const [editingBank, setEditingBank] = useState(false);
  const [bankAccount, setBankAccount] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankFullName, setBankFullName] = useState('');
  const [savingBank, setSavingBank] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);
  const [bankSaved, setBankSaved] = useState(false);

  const openBankEditor = () => {
    setBankAccount(employee?.bankAccount || '');
    setBankIfsc(employee?.bankIfsc || '');
    setBankFullName(employee?.bankFullName || '');
    setBankError(null);
    setBankSaved(false);
    setEditingBank(true);
  };

  const saveBankDetails = async () => {
    const account = bankAccount.trim();
    const ifsc = bankIfsc.trim().toUpperCase();
    const fullName = bankFullName.trim();
    if (account && !/^[0-9]{9,18}$/.test(account)) {
      setBankError('Account number must be 9 to 18 digits.');
      return;
    }
    if (ifsc && !IFSC_RE.test(ifsc)) {
      setBankError('IFSC code must be 11 characters. Example: SBIN0001234');
      return;
    }
    if (fullName && !BANK_NAME_RE.test(fullName)) {
      setBankError('Full name can use letters, spaces, dot and hyphen only.');
      return;
    }
    if (!account && !ifsc && !fullName) {
      setBankError('Enter at least one bank detail.');
      return;
    }
    setSavingBank(true);
    setBankError(null);
    try {
      const res = await apiPut<{
        employee?: { bank_account?: string | null; bank_ifsc?: string | null; bank_account_name?: string | null };
      }>(
        '/api/employee/my-site',
        { bank_account: account || null, bank_ifsc: ifsc || null, bank_account_name: fullName || null },
        { timeoutMs: 15_000 }
      );
      patchEmployee({
        bankAccount: res?.employee?.bank_account ?? (account || null),
        bankIfsc: res?.employee?.bank_ifsc ?? (ifsc || null),
        bankFullName: res?.employee?.bank_account_name ?? (fullName || null),
      });
      setEditingBank(false);
      setBankSaved(true);
    } catch (err: any) {
      setBankError(err?.backendMessage || err?.message || 'Could not save bank details. Try again.');
    } finally {
      setSavingBank(false);
    }
  };

  const initials = employee?.name
    ? employee.name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()
    : '??';

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      setLogoutDialogVisible(false);
    }
  };

  const permissionRows = [
    { key: 'camera', label: 'Camera', hint: 'Face check selfie', icon: 'camera-outline' as const },
    { key: 'locationForeground', label: 'Location', hint: 'On-site check', icon: 'location-outline' as const },
    { key: 'locationBackground', label: 'Background location', hint: 'Live shift tracking', icon: 'map-outline' as const },
  ] as const;

  const permColor = (s: string) =>
    s === 'granted' ? colors.success : s === 'denied' ? colors.danger : colors.warning;

  const permLabel = (s: string) =>
    s === 'granted' ? 'Allowed' : s === 'denied' ? 'Blocked' : s === 'unsupported' ? 'Not available' : 'Ask';

  const faceVerified = faceEnrolled === true || employee?.faceEnrolled === true;

  const accountRows = [
    { label: 'Full name', value: employee?.name || '—', icon: 'person-outline' as const },
    { label: 'Email', value: employee?.email || '—', icon: 'mail-outline' as const },
    { label: 'Phone number', value: employee?.phone || 'Not added', icon: 'call-outline' as const },
    { label: 'Employee ID', value: employee?.employeeCode || '—', icon: 'id-card-outline' as const },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        style={{ width: '100%', maxWidth: CONTENT_MAX_WIDTH, alignSelf: 'center' }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 110 + insets.bottom, paddingTop: insets.top + 12 }}
      >
        <ScreenHeader icon="person" title="Profile & settings" subtitle="Manage your account, location and security." />

        {/* Identity card */}
        <Card style={{ marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View
              style={{
                width: 68,
                height: 68,
                borderRadius: 34,
                backgroundColor: colors.primarySoft,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: colors.primary + '55',
              }}
            >
              <Text style={{ fontSize: font.xxl, fontWeight: '800', color: colors.primary }}>{initials}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: font.xl, fontWeight: '800', color: colors.text }} numberOfLines={1}>
                {employee?.name ?? '—'}
              </Text>
              <Text style={{ fontSize: font.sm, color: colors.textMuted }} numberOfLines={1}>
                {employee?.designation || employee?.role || 'Field Employee'}
              </Text>
              <View
                style={{
                  alignSelf: 'flex-start',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 5,
                  marginTop: 6,
                  backgroundColor: colors.surfaceAlt,
                  borderRadius: radius.pill,
                  paddingHorizontal: 9,
                  paddingVertical: 3,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Ionicons name="id-card-outline" size={12} color={colors.primary} />
                <Text style={{ fontSize: font.xs, fontWeight: '700', color: colors.textMuted }}>
                  {employee?.employeeCode || '—'}
                </Text>
              </View>
            </View>
          </View>
        </Card>

        {/* Personal details */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel label="Personal Details" />
          <View style={{ gap: 0 }}>
            {accountRows.map((row, idx) => (
              <View
                key={row.label}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 10,
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderTopColor: colors.borderSubtle,
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    backgroundColor: colors.surfaceAlt,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <Ionicons name={row.icon} size={14} color={colors.textMuted} />
                </View>
                <Text style={{ flex: 1, fontSize: font.sm, color: colors.textMuted }}>{row.label}</Text>
                <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.text, flexShrink: 1, textAlign: 'right' }} numberOfLines={1}>
                  {row.value}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        {/* Face verification */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel label="Face Verification" />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                backgroundColor: faceVerified ? colors.successSoft : colors.warningSoft,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: (faceVerified ? colors.success : colors.warning) + '45',
              }}
            >
              <Ionicons
                name={faceVerified ? 'shield-checkmark' : 'scan-outline'}
                size={22}
                color={faceVerified ? colors.success : colors.warning}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: font.base, fontWeight: '700', color: faceVerified ? colors.success : colors.warning }}>
                {faceVerified ? 'Face Verified' : 'Face Not Verified'}
              </Text>
              <Text style={{ fontSize: font.xs, color: colors.textMuted, marginTop: 2 }}>
                {faceVerified
                  ? employee?.faceEnrolledAt
                    ? `Registered on ${new Date(employee.faceEnrolledAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`
                    : 'Your face is registered for punch in and punch out.'
                  : 'Complete face setup before you punch in.'}
              </Text>
            </View>
            <View
              style={{
                backgroundColor: (faceVerified ? colors.success : colors.warning) + '20',
                borderRadius: radius.pill,
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderWidth: 1,
                borderColor: (faceVerified ? colors.success : colors.warning) + '45',
              }}
            >
              <Text style={{ fontSize: font.xs, fontWeight: '800', color: faceVerified ? colors.success : colors.warning }}>
                {faceVerified ? 'VERIFIED' : 'PENDING'}
              </Text>
            </View>
          </View>
        </Card>

        {/* Bank account details */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel
            label="Bank Account Details"
            right={
              !editingBank ? (
                <Button
                  label={employee?.bankAccount || employee?.bankIfsc || employee?.bankFullName ? 'Edit' : 'Add'}
                  variant="ghost"
                  size="xs"
                  icon="create-outline"
                  onPress={openBankEditor}
                />
              ) : undefined
            }
          />
          {editingBank ? (
            <View style={{ gap: 10 }}>
              <View>
                <Text style={{ fontSize: font.xs, color: colors.textMuted, marginBottom: 4 }}>Bank account number</Text>
                <TextInput
                  value={bankAccount}
                  onChangeText={(v) => setBankAccount(v.replace(/\D/g, '').slice(0, 18))}
                  placeholder="e.g. 123456789012"
                  placeholderTextColor={colors.textFaint}
                  keyboardType="number-pad"
                  maxLength={18}
                  style={{
                    backgroundColor: colors.surfaceAlt,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: font.base,
                    color: colors.text,
                  }}
                />
              </View>
              <View>
                <Text style={{ fontSize: font.xs, color: colors.textMuted, marginBottom: 4 }}>IFSC code</Text>
                <TextInput
                  value={bankIfsc}
                  onChangeText={(v) => setBankIfsc(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))}
                  placeholder="e.g. SBIN0001234"
                  placeholderTextColor={colors.textFaint}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={11}
                  style={{
                    backgroundColor: colors.surfaceAlt,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: font.base,
                    color: colors.text,
                  }}
                />
              </View>
              <View>
                <Text style={{ fontSize: font.xs, color: colors.textMuted, marginBottom: 4 }}>Full name</Text>
                <TextInput
                  value={bankFullName}
                  onChangeText={(v) => setBankFullName(v.replace(/[^A-Za-z .'-]/g, '').slice(0, 100))}
                  placeholder="Name as in bank account"
                  placeholderTextColor={colors.textFaint}
                  autoCapitalize="words"
                  autoCorrect={false}
                  maxLength={100}
                  style={{
                    backgroundColor: colors.surfaceAlt,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                    fontSize: font.base,
                    color: colors.text,
                  }}
                />
              </View>
              {bankError ? (
                <Text style={{ fontSize: font.sm, color: colors.danger }}>{bankError}</Text>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Save"
                    variant="primary"
                    size="sm"
                    icon="checkmark-outline"
                    loading={savingBank}
                    fullWidth
                    onPress={saveBankDetails}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Cancel"
                    variant="secondary"
                    size="sm"
                    disabled={savingBank}
                    fullWidth
                    onPress={() => {
                      setEditingBank(false);
                      setBankError(null);
                    }}
                  />
                </View>
              </View>
            </View>
          ) : employee?.bankAccount || employee?.bankIfsc || employee?.bankFullName ? (
            <View>
              <InfoRow label="Account number" value={employee?.bankAccount || 'Not added'} icon="card-outline" />
              <InfoRow label="IFSC code" value={employee?.bankIfsc || 'Not added'} icon="business-outline" />
              <InfoRow label="Full name" value={employee?.bankFullName || 'Not added'} icon="person-outline" />
              {bankSaved ? (
                <Text style={{ fontSize: font.xs, color: colors.success, marginTop: 4 }}>Bank details saved.</Text>
              ) : null}
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 12, borderWidth: 1, borderColor: colors.border }}>
              <Ionicons name="information-circle-outline" size={18} color={colors.textMuted} />
              <Text style={{ flex: 1, fontSize: font.sm, color: colors.textMuted, lineHeight: 19 }}>
                Bank details are not added yet. Tap Add to enter your account number, IFSC code and full name.
              </Text>
            </View>
          )}
        </Card>

        {/* App permissions */}
        <Card style={{ marginBottom: 14 }}>
          <SectionLabel
            label="App Permissions"
            right={
              <Button label="Refresh" variant="ghost" size="xs" icon="refresh-outline" onPress={refreshPermissions} />
            }
          />
          {permissionRows.map(({ key, label, hint, icon }, idx) => {
            const status = permissions[key];
            const color = permColor(status);
            return (
              <View
                key={key}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 10,
                  borderTopWidth: idx === 0 ? 0 : 1,
                  borderTopColor: colors.borderSubtle,
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    backgroundColor: colors.surfaceAlt,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <Ionicons name={icon} size={14} color={colors.textMuted} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.text }}>{label}</Text>
                  <Text style={{ fontSize: font.xs, color: colors.textFaint }}>{hint}</Text>
                </View>
                <View
                  style={{
                    backgroundColor: color + '20',
                    borderRadius: radius.pill,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderWidth: 1,
                    borderColor: color + '45',
                  }}
                >
                  <Text style={{ fontSize: font.xs, fontWeight: '700', color }}>{permLabel(status)}</Text>
                </View>
              </View>
            );
          })}
          {!isWeb && Platform.OS === 'android' && (
            <Button
              label="Open App Settings"
              variant="secondary"
              size="sm"
              icon="settings-outline"
              fullWidth
              onPress={() => {
                Linking.openSettings().catch(() => {});
              }}
            />
          )}
        </Card>

        {/* Sign out */}
        <Card style={{ marginBottom: 14 }}>
          <Pressable
            onPress={() => setLogoutDialogVisible(true)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              height: 48,
              borderRadius: radius.lg,
              backgroundColor: pressed ? '#B02020' : colors.danger,
            })}
          >
            <Ionicons name="log-out-outline" size={18} color="#FFFFFF" />
            <Text style={{ fontSize: font.base, fontWeight: '700', color: '#FFFFFF' }}>Sign Out</Text>
          </Pressable>
        </Card>

        <Text style={{ fontSize: font.xs, color: colors.textFaint, textAlign: 'center' }}>
          SERA by Vefixx
        </Text>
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
