import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Building2,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { Avatar, Badge, ErrorBanner, PageHeader, Skeleton, Spinner, useToast } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { endpoints, errorMessage } from '../lib/api';
import { fmtDateUTC } from '../lib/format';
import type { User } from '../lib/types';

interface CompanyInfo {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  industry: string | null;
  created_at?: string;
}

const PASSWORD_RULES: { label: string; test: (v: string) => boolean }[] = [
  { label: 'At least 8 characters', test: (v) => v.length >= 8 },
  { label: 'At least one letter and one number', test: (v) => /[A-Za-z]/.test(v) && /[0-9]/.test(v) },
];

export default function Profile() {
  const { user, logout, updateUser } = useAuth();
  const { push } = useToast();

  const [profile, setProfile] = useState<User | null>(user);
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [loading, setLoading] = useState(!user);
  const [error, setError] = useState<string | null>(null);

  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await endpoints.profile();
      setProfile(res.user);
      setCompany(res.company);
      setFullName(res.user.full_name ?? '');
      setPhone(res.user.phone ?? '');
      updateUser(res.user);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [updateUser]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    if (fullName.trim().length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }
    if (phone.trim() && !/^[+]?[\d\s()-]{7,20}$/.test(phone.trim())) {
      setProfileError('Enter a valid phone number.');
      return;
    }
    setSavingProfile(true);
    try {
      const res = await endpoints.updateProfile({ full_name: fullName.trim(), phone: phone.trim() || null });
      setProfile(res.user);
      updateUser(res.user);
      setFullName(res.user.full_name);
      setPhone(res.user.phone ?? '');
      push({ tone: 'success', title: 'Profile updated', message: 'Your account details were saved.' });
    } catch (err) {
      setProfileError(errorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (!currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (!PASSWORD_RULES.every((r) => r.test(newPassword))) {
      setPasswordError('New password must be at least 8 characters with a letter and a number.');
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError('New password must be different from the current password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New password and confirm password do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await endpoints.changePassword({ current_password: currentPassword, new_password: newPassword });
      if (res.user) updateUser(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      push({ tone: 'success', title: 'Password changed', message: res.message || 'Use your new password on the next sign in.' });
    } catch (err) {
      setPasswordError(errorMessage(err));
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading && !profile) {
    return (
      <div>
        <PageHeader eyebrow="Account" title="Profile & security" />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="panel space-y-4 p-5">
            <Skeleton className="h-16 w-16 rounded-full" />
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
          <div className="panel space-y-3 p-5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-28" />
          </div>
        </div>
      </div>
    );
  }

  const activeUser = profile ?? user;

  return (
    <div>
      <PageHeader
        eyebrow="Account"
        title="Profile & security"
        subtitle="Manage your admin details, password and account security."
        actions={
          <button type="button" className="btn btn-ghost" onClick={logout}>
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* Identity + workspace */}
        <div className="min-w-0 space-y-5">
          <div className="panel relative overflow-hidden p-5 sm:p-6">
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-[#3B82F6]/80 via-transparent to-transparent" />
            <div className="flex flex-wrap items-center gap-4">
              <Avatar name={activeUser?.full_name ?? 'Admin'} size="lg" />
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-display text-xl font-semibold tracking-tight text-[#F0F5FF]">
                  {activeUser?.full_name ?? 'Administrator'}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge tone="blue">
                    <ShieldCheck className="h-3 w-3" />
                    {activeUser?.role === 'ADMIN' ? 'Administrator' : 'Employee'}
                  </Badge>
                  <Badge tone="lime">Active</Badge>
                </div>
              </div>
            </div>

            <div className="mt-5 grid gap-2.5 text-sm">
              <div className="panel-inset flex items-center gap-3 px-3.5 py-3">
                <Mail className="h-4 w-4 shrink-0 text-[#3B82F6]" />
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-[#546A85]">Work email</div>
                  <div className="truncate font-medium text-[#F0F5FF]">{activeUser?.email ?? '—'}</div>
                </div>
              </div>
              <div className="panel-inset flex items-center gap-3 px-3.5 py-3">
                <Phone className="h-4 w-4 shrink-0 text-[#3B82F6]" />
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-[#546A85]">Phone</div>
                  <div className="truncate font-medium text-[#F0F5FF]">{activeUser?.phone || 'Not added'}</div>
                </div>
              </div>
              <div className="panel-inset flex items-center gap-3 px-3.5 py-3">
                <Building2 className="h-4 w-4 shrink-0 text-[#3B82F6]" />
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-[#546A85]">Company workspace</div>
                  <div className="truncate font-medium text-[#F0F5FF]">{company?.name || 'VeFixx workspace'}</div>
                  {company?.industry && <div className="truncate text-[11px] text-[#546A85]">{company.industry}</div>}
                </div>
              </div>
              <div className="panel-inset flex items-center gap-3 px-3.5 py-3">
                <UserRound className="h-4 w-4 shrink-0 text-[#3B82F6]" />
                <div className="min-w-0">
                  <div className="text-[11px] uppercase tracking-[0.12em] text-[#546A85]">Account created</div>
                  <div className="truncate font-medium text-[#F0F5FF]">
                    {activeUser?.created_at ? fmtDateUTC(activeUser.created_at) : '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Edit details */}
          <form onSubmit={saveProfile} className="panel p-5 sm:p-6" noValidate>
            <h3 className="font-display text-base font-semibold text-[#F0F5FF]">Personal details</h3>
            <p className="mt-0.5 text-xs text-[#8AA3C0]">Update the name and phone number shown in the console.</p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="profile-name">Full name</label>
                <input
                  id="profile-name"
                  className="field"
                  value={fullName}
                  maxLength={80}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                />
              </div>
              <div>
                <label className="label" htmlFor="profile-phone">Phone number</label>
                <input
                  id="profile-phone"
                  className="field mono"
                  value={phone}
                  maxLength={20}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  autoComplete="tel"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="profile-email">Work email</label>
                <input id="profile-email" className="field mono" value={activeUser?.email ?? ''} disabled />
                <p className="mt-1.5 text-[11px] text-[#546A85]">Email is used for sign in and security codes. Contact support to change it.</p>
              </div>
            </div>

            {profileError && (
              <div className="mt-4 rounded-xl border border-[#F87171]/30 bg-[#F87171]/[0.08] px-3.5 py-3 text-[13px] text-[#ffb3b3]">
                {profileError}
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                {savingProfile ? <Spinner /> : <Save className="h-4 w-4" />}
                Save details
              </button>
            </div>
          </form>
        </div>

        {/* Security */}
        <div className="min-w-0 space-y-5">
          <form onSubmit={savePassword} className="panel p-5 sm:p-6" noValidate>
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
                <KeyRound className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-base font-semibold text-[#F0F5FF]">Change password</h3>
                <p className="mt-0.5 text-xs text-[#8AA3C0]">Use a strong password that you do not use on other sites.</p>
              </div>
            </div>

            <div className="mt-5 grid gap-4">
              <div>
                <label className="label" htmlFor="current-password">Current password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#546A85]" />
                  <input
                    id="current-password"
                    type={showCurrent ? 'text' : 'password'}
                    className="field pl-10 pr-12"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-[#8AA3C0] hover:bg-white/5"
                    aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  >
                    {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="new-password">New password</label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#546A85]" />
                    <input
                      id="new-password"
                      type={showNew ? 'text' : 'password'}
                      className="field pl-10 pr-12"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((v) => !v)}
                      className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-[#8AA3C0] hover:bg-white/5"
                      aria-label={showNew ? 'Hide new password' : 'Show new password'}
                    >
                      {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="label" htmlFor="confirm-password">Confirm new password</label>
                  <input
                    id="confirm-password"
                    type={showNew ? 'text' : 'password'}
                    className="field"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {PASSWORD_RULES.map((rule) => {
                  const ok = rule.test(newPassword);
                  return (
                    <span
                      key={rule.label}
                      className="inline-flex items-center gap-1.5 text-xs"
                      style={{ color: ok ? '#22C55E' : '#8AA3C0' }}
                    >
                      {ok ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
                      {rule.label}
                    </span>
                  );
                })}
              </div>
            </div>

            {passwordError && (
              <div className="mt-4 rounded-xl border border-[#F87171]/30 bg-[#F87171]/[0.08] px-3.5 py-3 text-[13px] text-[#ffb3b3]">
                {passwordError}
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button type="submit" className="btn btn-primary" disabled={savingPassword}>
                {savingPassword ? <Spinner /> : <KeyRound className="h-4 w-4" />}
                Update password
              </button>
            </div>
          </form>

          <div className="panel p-5 sm:p-6">
            <h3 className="font-display text-base font-semibold text-[#F0F5FF]">Account security</h3>
            <ul className="mt-4 space-y-3 text-sm text-[#A8BDD4]">
              <li className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" />
                <span>Email verification code (OTP) protects new accounts. Codes expire in 10 minutes and allow 5 attempts.</span>
              </li>
              <li className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" />
                <span>Passwords are stored as bcrypt hashes. Sign-in sessions expire after 12 hours.</span>
              </li>
              <li className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" />
                <span>Sign-in attempts and password changes are rate limited to block repeated guessing.</span>
              </li>
            </ul>
            <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-[11px] leading-relaxed text-[#546A85]">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>If you think your account was used without permission, change your password and sign out from this page.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
