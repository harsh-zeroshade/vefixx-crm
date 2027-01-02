import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  Eye,
  EyeOff,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  Pencil,
  RefreshCw,
  Search,
  Shield,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { fmtCurrency } from '../lib/format';
import { Avatar, Badge, EmptyState, ErrorBanner, Modal, PageHeader, Skeleton, Spinner } from '../components/ui';
import { Logo } from '../components/Layout';

const SUPER_TOKEN_KEY = 'vefixx_super_token';
const SUPER_EMAIL_KEY = 'vefixx_super_email';

function getSuperToken() { return localStorage.getItem(SUPER_TOKEN_KEY); }
function setSuperToken(t: string | null) {
  if (t) localStorage.setItem(SUPER_TOKEN_KEY, t);
  else localStorage.removeItem(SUPER_TOKEN_KEY);
}

class SuperError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function superApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getSuperToken();
  const headers: Record<string, string> = { ...(options.headers as Record<string, string> | undefined) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  let r: Response;
  try {
    r = await fetch(path, { ...options, headers });
  } catch {
    throw new SuperError(0, 'Network error. Check your connection and try again.');
  }
  const text = await r.text();
  let data: Record<string, unknown> = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
  if (!r.ok) {
    throw new SuperError(r.status, String(data.message || data.error || 'Request failed'));
  }
  return data as T;
}

type Stats = {
  total_companies: number; active_companies: number; total_employees: number; total_admins: number;
  total_sites: number; active_subscriptions: number; trial_companies: number; expired_companies: number;
  total_revenue: number; paid_orders: number; pending_orders: number; invoice_revenue: number; pending_invoices: number;
};
type Company = {
  id: number; name: string; email: string; slug: string; phone: string | null; industry: string | null;
  plan_id: number | null; plan_name: string; plan_slug: string; plan_expires_at: string | null; trial_ends_at: string | null;
  employee_count: number; admin_count: number; paid_revenue: number; is_active: boolean; email_verified: boolean; created_at: string;
};
type Plan = { id: number; slug: string; name: string; price_per_employee_per_month: number; max_employees: number; features: string[]; is_active: boolean };
type Payment = {
  id: number; order_id?: string; company_id: number; company_name: string; company_email: string | null;
  plan_name: string; amount: number; currency?: string; months?: number; employee_count?: number;
  status: string; utr?: string | null; method?: string | null; paid_at?: string | null;
  billing_month?: string; created_at: string;
};
type SuperAdminAccount = { id: number; email: string; full_name: string; is_active: boolean; created_at?: string };

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'companies', label: 'Companies', icon: Building2 },
  { id: 'plans', label: 'Plans', icon: Layers },
  { id: 'payments', label: 'Billing', icon: CreditCard },
  { id: 'account', label: 'Account', icon: UserCog },
] as const;
type TabId = (typeof NAV_ITEMS)[number]['id'];

const PAGE_LABELS: Record<TabId, string> = {
  overview: 'Overview',
  companies: 'Companies',
  plans: 'Plans',
  payments: 'Billing',
  account: 'Account',
};

function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function morningGreeting() {
  return new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';
}

const ACCENTS = {
  blue: {
    text: 'text-[#3B82F6]',
    chip: 'border-[#3B82F6]/25 bg-[#3B82F6]/10',
    line: 'from-[#3B82F6]/80',
  },
  cyan: {
    text: 'text-[#38BDF8]',
    chip: 'border-[#38BDF8]/25 bg-[#38BDF8]/10',
    line: 'from-[#38BDF8]/80',
  },
  coral: {
    text: 'text-[#F87171]',
    chip: 'border-[#F87171]/25 bg-[#F87171]/10',
    line: 'from-[#F87171]/80',
  },
  amber: {
    text: 'text-[#FBBF24]',
    chip: 'border-[#FBBF24]/25 bg-[#FBBF24]/10',
    line: 'from-[#FBBF24]/80',
  },
} as const;

function KpiCard({
  label,
  value,
  sub,
  icon,
  accent,
  delay,
  loading,
  onClick,
}: {
  label: string;
  value: string;
  sub?: React.ReactNode;
  icon: React.ReactNode;
  accent: keyof typeof ACCENTS;
  delay: number;
  loading?: boolean;
  onClick?: () => void;
}) {
  if (loading) {
    return (
      <div className="panel p-5">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-4 h-9 w-28" />
        <Skeleton className="mt-4 h-3 w-36" />
      </div>
    );
  }
  const a = ACCENTS[accent];
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35 }}
      onClick={onClick}
      className={`panel group relative overflow-hidden p-5 ${onClick ? 'cursor-pointer transition hover:border-white/15' : ''}`}
    >
      <div className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r ${a.line} via-transparent to-transparent`} />
      <div className="flex items-start justify-between gap-3">
        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8AA3C0]">{label}</div>
        <div className={`grid h-9 w-9 place-items-center rounded-xl border ${a.chip} ${a.text}`}>{icon}</div>
      </div>
      <div className="mt-3 font-display text-[34px] font-semibold leading-none tracking-tight text-[#F0F5FF]">{value}</div>
      {sub && <div className="mt-3 text-xs leading-relaxed text-[#8AA3C0]">{sub}</div>}
    </motion.div>
  );
}

function LoginScreen({ onLogin }: { onLogin: (email: string) => void }) {
  const [email, setEmail] = useState(localStorage.getItem(SUPER_EMAIL_KEY) || 'zeroshadetechnology@gmail.com');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError(null);
    try {
      const res = await superApi<{ token: string; admin: { email: string } }>('/api/super/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setSuperToken(res.token);
      localStorage.setItem(SUPER_EMAIL_KEY, res.admin?.email || email);
      onLogin(res.admin?.email || email);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div id="main-content" tabIndex={-1} style={{ display: 'flex', minHeight: '100dvh', background: '#060D1A' }}>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflowY: 'auto', padding: '32px 24px' }}>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          style={{ width: '100%', maxWidth: 400, margin: 'auto' }}
        >
          <div className="mb-6">
            <Logo />
          </div>

          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#F87171' }}>
              Platform admin access
            </div>
            <h1 style={{
              margin: '6px 0 0',
              fontFamily: '"Space Grotesk",ui-sans-serif,sans-serif',
              fontSize: '1.625rem', fontWeight: 700, letterSpacing: '-0.02em',
              color: '#F0F5FF', lineHeight: 1.2,
            }}>
              Sign in to platform admin
            </h1>
            <p style={{ marginTop: 6, fontSize: '0.8125rem', color: '#8AA3C0' }}>
              Manage companies, plans and billing across Vefixx.
            </p>
          </div>

          <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
            <div>
              <label className="label" htmlFor="super-email">Email</label>
              <div style={{ position: 'relative' }}>
                <Mail style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', width: 16, height: 16, color: '#8AA3C0', pointerEvents: 'none' }} />
                <input
                  id="super-email"
                  type="email"
                  autoComplete="username"
                  className="field"
                  style={{ paddingLeft: 42 }}
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="super-password">Password</label>
              <div style={{ position: 'relative' }}>
                <Lock style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', width: 16, height: 16, color: '#8AA3C0', pointerEvents: 'none' }} />
                <input
                  id="super-password"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="field"
                  style={{ paddingLeft: 42, paddingRight: 48 }}
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(v => !v)}
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                  aria-pressed={showPwd}
                  style={{
                    position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer', color: '#8AA3C0',
                    padding: 10, minWidth: 44, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  }}
                >
                  {showPwd ? <EyeOff style={{ width: 16, height: 16 }} /> : <Eye style={{ width: 16, height: 16 }} />}
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" style={{
                display: 'flex', alignItems: 'flex-start', gap: 10,
                borderRadius: 12, padding: '10px 14px', fontSize: '0.8125rem',
                background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', color: '#FCA5A5',
              }}>
                <AlertCircle style={{ width: 15, height: 15, flexShrink: 0, marginTop: 1, color: '#F87171' }} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              style={{ height: 46, fontSize: '0.9375rem', marginTop: 4 }}
              disabled={loading}
            >
              {loading && <Spinner className="h-4 w-4" />}
              {loading ? 'Signing in…' : 'Sign in to platform admin'}
              {!loading && <ArrowRight style={{ width: 16, height: 16 }} />}
            </button>
          </form>

          <div style={{ marginTop: 20, textAlign: 'center' }}>
            <p style={{ fontSize: '0.6875rem', color: '#8AA3C0' }}>
              Secured with JWT · Platform admin only
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

export default function SuperAdmin() {
  const [loggedIn, setLoggedIn] = useState(!!getSuperToken());
  const [accountEmail, setAccountEmail] = useState(localStorage.getItem(SUPER_EMAIL_KEY) || '');
  const [tab, setTab] = useState<TabId>('overview');
  const [collapsed, setCollapsed] = useState(() => window.innerWidth <= 768);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [stats, setStats] = useState<Stats | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [orders, setOrders] = useState<Payment[]>([]);
  const [invoices, setInvoices] = useState<Payment[]>([]);
  const [account, setAccount] = useState<SuperAdminAccount | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState('');

  // Modals
  const [planModal, setPlanModal] = useState<Company | null>(null);
  const [planSlug, setPlanSlug] = useState('growth');
  const [planMonths, setPlanMonths] = useState(12);
  const [editCompany, setEditCompany] = useState<Company | null>(null);
  const [editForm, setEditForm] = useState({ name: '', email: '', phone: '', industry: '', is_active: true, extend_trial_days: 0 });
  const [editPlan, setEditPlan] = useState<Plan | null>(null);
  const [planForm, setPlanForm] = useState({ name: '', price: '', max_employees: '', features: '', is_active: true });
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Account forms
  const [profileName, setProfileName] = useState('');
  const [pwdForm, setPwdForm] = useState({ current: '', next: '', confirm: '' });
  const [newAdmin, setNewAdmin] = useState({ email: '', full_name: '', password: '' });

  // IST clock
  useEffect(() => {
    const tick = () => {
      const ist = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
      setNow(ist);
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, []);

  // Close mobile drawer on tab change or resize to desktop
  useEffect(() => { setMobileOpen(false); }, [tab]);
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 1024) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const logout = useCallback(() => {
    setSuperToken(null);
    setLoggedIn(false);
    setStats(null); setCompanies([]); setPlans([]); setOrders([]); setInvoices([]);
  }, []);

  const handleError = useCallback((err: unknown) => {
    if (err instanceof SuperError && err.status === 401) {
      logout();
      return;
    }
    setError(err instanceof Error ? err.message : 'Something went wrong');
  }, [logout]);

  const loadCore = useCallback(async () => {
    if (!loggedIn) return;
    setLoading(true);
    setError(null);
    try {
      const [s, c, p, a] = await Promise.all([
        superApi<Stats>('/api/super/stats'),
        superApi<{ companies: Company[] }>('/api/super/companies'),
        superApi<{ plans: Plan[] }>('/api/super/plans'),
        superApi<{ admin: SuperAdminAccount }>('/api/super/account'),
      ]);
      setStats(s); setCompanies(c.companies); setPlans(p.plans); setAccount(a.admin);
      setProfileName(a.admin.full_name || '');
      setAccountEmail(a.admin.email || accountEmail);
    } catch (err) { handleError(err); }
    finally { setLoading(false); }
  }, [loggedIn, handleError, accountEmail]);

  const loadPayments = useCallback(async (status = orderFilter) => {
    if (!loggedIn) return;
    setLoading(true);
    try {
      const qs = status ? `?status=${encodeURIComponent(status)}` : '';
      const p = await superApi<{ orders: Payment[]; invoices: Payment[] }>(`/api/super/payments${qs}`);
      setOrders(p.orders); setInvoices(p.invoices);
    } catch (err) { handleError(err); }
    finally { setLoading(false); }
  }, [loggedIn, orderFilter, handleError]);

  useEffect(() => { void loadCore(); }, [loadCore]);
  useEffect(() => { if (tab === 'payments') void loadPayments(); }, [tab, loadPayments]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [notice]);

  const filteredCompanies = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter(c => `${c.name} ${c.email} ${c.slug} ${c.phone || ''}`.toLowerCase().includes(q));
  }, [companies, search]);

  if (!loggedIn) return <LoginScreen onLogin={(email) => { setAccountEmail(email); setLoggedIn(true); }} />;

  const refreshCurrent = () => {
    void loadCore();
    if (tab === 'payments') void loadPayments();
  };

  const runCompanyAction = async (body: Record<string, unknown>, okMsg: string) => {
    setBusy(true); setModalError(null);
    try {
      await superApi('/api/super/companies', { method: 'PUT', body: JSON.stringify(body) });
      setNotice(okMsg);
      setPlanModal(null); setEditCompany(null);
      await loadCore();
    } catch (err) {
      if (err instanceof SuperError && err.status === 401) { logout(); return; }
      setModalError(err instanceof Error ? err.message : 'Update failed');
    } finally { setBusy(false); }
  };

  const openEditCompany = (c: Company) => {
    setEditCompany(c);
    setModalError(null);
    setEditForm({ name: c.name, email: c.email, phone: c.phone || '', industry: c.industry || '', is_active: c.is_active, extend_trial_days: 0 });
  };

  const openEditPlan = (p: Plan) => {
    setEditPlan(p);
    setModalError(null);
    setPlanForm({
      name: p.name,
      price: String(p.price_per_employee_per_month),
      max_employees: String(p.max_employees),
      features: (p.features || []).join('\n'),
      is_active: p.is_active !== false,
    });
  };

  const savePlan = async () => {
    if (!editPlan) return;
    setBusy(true); setModalError(null);
    try {
      const features = planForm.features.split(/[\n,]/).map(s => s.trim()).filter(Boolean);
      await superApi('/api/super/plans', {
        method: 'PUT',
        body: JSON.stringify({
          id: editPlan.id,
          name: planForm.name.trim(),
          price_per_employee_per_month: Number(planForm.price) || 0,
          max_employees: Number(planForm.max_employees) || 0,
          features,
          is_active: planForm.is_active,
        }),
      });
      setNotice(`Plan "${planForm.name}" updated.`);
      setEditPlan(null);
      await loadCore();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Could not save plan');
    } finally { setBusy(false); }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pwdForm.next !== pwdForm.confirm) { setError('New password and confirm password do not match.'); return; }
    setBusy(true);
    try {
      await superApi('/api/super/account', { method: 'PUT', body: JSON.stringify({ action: 'password', current_password: pwdForm.current, new_password: pwdForm.next }) });
      setPwdForm({ current: '', next: '', confirm: '' });
      setNotice('Password updated.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not change password'); }
    finally { setBusy(false); }
  };

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setBusy(true);
    try {
      await superApi('/api/super/account', { method: 'PUT', body: JSON.stringify({ action: 'profile', full_name: profileName.trim() }) });
      setNotice('Profile updated.');
      await loadCore();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not update profile'); }
    finally { setBusy(false); }
  };

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setBusy(true);
    try {
      await superApi('/api/super/account', { method: 'PUT', body: JSON.stringify({ action: 'create_admin', email: newAdmin.email, full_name: newAdmin.full_name, new_password: newAdmin.password }) });
      setNotice('New super admin created.');
      setNewAdmin({ email: '', full_name: '', password: '' });
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not create super admin'); }
    finally { setBusy(false); }
  };

  const planAccent: Record<string, string> = { starter: '#22C55E', growth: '#3B82F6', pro: '#8B5CF6' };
  const orderTone = (s: string) => s === 'paid' ? 'lime' : s === 'pending' || s === 'awaiting_reconciliation' || s === 'manual_review' ? 'amber' : 'coral';

  const pad = (n: number) => String(n).padStart(2, '0');
  const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const displayName = account?.full_name || 'Super Admin';
  const firstName = displayName.split(' ')[0];

  /* ── Sidebar inner markup (shared between desktop & mobile) ── */
  const SidebarInner = ({ mobile = false }: { mobile?: boolean }) => {
    const isCollapsed = mobile ? false : collapsed;
    return (
      <div className="flex h-full flex-col">
        {/* Header: logo + toggle */}
        <div
          className="flex items-center border-b"
          style={{
            height: 64,
            borderColor: 'rgba(255,255,255,0.07)',
            padding: '0 18px',
            justifyContent: 'space-between',
            position: 'relative',
          }}
        >
          <Logo collapsed={isCollapsed} />

          {mobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close nav menu"
              style={{
                position: 'absolute', right: 18, height: 36, width: 36,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                borderRadius: 8, border: 'none', cursor: 'pointer',
                background: 'rgba(255,255,255,0.06)', color: '#8AA3C0',
              }}
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {!mobile && (
            <button
              type="button"
              onClick={() => setCollapsed(v => !v)}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              style={{
                position: 'absolute', right: 18, height: 36, width: 36,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                borderRadius: 8, border: 'none', cursor: 'pointer',
                background: 'rgba(255,255,255,0.06)', color: '#8AA3C0',
                transition: 'background 0.3s ease, color 0.3s ease, transform 0.4s ease',
                transform: isCollapsed ? 'rotate(180deg)' : 'none',
              }}
              onMouseEnter={e => Object.assign((e.currentTarget as HTMLElement).style, { background: 'rgba(59,130,246,0.14)', color: '#3B82F6' })}
              onMouseLeave={e => Object.assign((e.currentTarget as HTMLElement).style, { background: 'rgba(255,255,255,0.06)', color: '#8AA3C0' })}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Nav links */}
        <div
          className="no-scrollbar flex-1 overflow-hidden"
          style={{ padding: '16px 10px', overflowY: isCollapsed ? 'hidden' : 'auto', overscrollBehavior: 'contain' }}
        >
          {!isCollapsed && (
            <div
              className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-[0.2em]"
              style={{ color: '#8AA3C0', whiteSpace: 'nowrap' }}
            >
              Platform
            </div>
          )}

          <nav className="flex flex-col gap-0.5">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const isActive = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={isCollapsed ? label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => { setTab(id); setError(null); }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    borderRadius: 8, padding: '10px 12px', width: '100%',
                    textAlign: 'left', whiteSpace: 'nowrap', cursor: 'pointer',
                    color: isActive ? '#F0F5FF' : '#8AA3C0',
                    background: isActive ? 'rgba(59,130,246,0.14)' : 'transparent',
                    border: 'none',
                    borderLeft: isActive && !isCollapsed ? '3px solid #3B82F6' : '3px solid transparent',
                    transition: 'background 0.25s ease, color 0.25s ease',
                  }}
                  onMouseEnter={e => { const el = e.currentTarget as HTMLElement; if (!el.style.borderLeft.includes('3B82F6')) { el.style.background = 'rgba(255,255,255,0.05)'; el.style.color = '#C8D8EC'; } }}
                  onMouseLeave={e => { const el = e.currentTarget as HTMLElement; if (!el.style.borderLeft.includes('3B82F6')) { el.style.background = 'transparent'; el.style.color = '#8AA3C0'; } }}
                >
                  <Icon
                    className="shrink-0"
                    style={{ width: 18, height: 18, color: isActive ? '#3B82F6' : 'inherit', flexShrink: 0 }}
                  />
                  <span
                    style={{
                      opacity: isCollapsed ? 0 : 1,
                      width: isCollapsed ? 0 : 'auto',
                      overflow: 'hidden',
                      fontSize: '0.875rem',
                      fontWeight: 500,
                      transition: 'opacity 0.3s ease, width 0.3s ease',
                    }}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer: scope note + user */}
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.07)', padding: '12px 10px' }}>
          {!isCollapsed && (
            <div
              className="mb-2 rounded-xl px-3 py-2.5"
              style={{ background: 'rgba(255,255,255,0.025)', border: '1px solid rgba(255,255,255,0.06)' }}
            >
              <div className="flex items-center gap-2 text-[11px]" style={{ color: '#8AA3C0' }}>
                <Shield className="h-3 w-3 shrink-0" style={{ color: '#F87171' }} />
                Platform admin access
              </div>
              <p className="mt-1 text-[10px] leading-relaxed" style={{ color: '#8AA3C0' }}>Companies · plans · billing</p>
            </div>
          )}

          <div
            className="flex items-center rounded-xl"
            style={{
              gap: isCollapsed ? 0 : 10,
              padding: '8px 10px',
              background: 'rgba(255,255,255,0.025)',
              border: '1px solid rgba(255,255,255,0.07)',
              overflow: 'hidden',
              justifyContent: isCollapsed ? 'center' : 'flex-start',
              transition: 'gap 0.3s ease',
            }}
          >
            <Avatar name={displayName} size="sm" />
            <div
              style={{
                flex: 1, minWidth: 0,
                opacity: isCollapsed ? 0 : 1,
                width: isCollapsed ? 0 : 'auto',
                overflow: 'hidden',
                transition: 'opacity 0.3s ease, width 0.3s ease',
              }}
            >
              <div className="truncate text-sm font-semibold" style={{ color: '#F0F5FF', whiteSpace: 'nowrap' }}>{displayName}</div>
              <div className="truncate text-[11px]" style={{ color: '#8AA3C0', whiteSpace: 'nowrap' }}>{account?.email || accountEmail}</div>
            </div>
            {!isCollapsed && (
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                aria-label="Sign out"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors"
                style={{ color: '#8AA3C0' }}
                onMouseEnter={e => Object.assign((e.currentTarget as HTMLElement).style, { background: 'rgba(248,113,113,0.12)', color: '#F87171' })}
                onMouseLeave={e => Object.assign((e.currentTarget as HTMLElement).style, { background: 'transparent', color: '#8AA3C0' })}
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-dvh" style={{ background: '#060D1A' }}>

      {/* ── Desktop sidebar ── */}
      <aside
        className="sticky top-0 hidden h-dvh flex-shrink-0 overflow-hidden lg:block"
        style={{
          width: collapsed ? 72 : 260,
          transition: 'width 0.4s ease',
          borderRight: '1px solid rgba(255,255,255,0.07)',
          background: 'linear-gradient(180deg, #0A1424 0%, #060D1A 100%)',
          zIndex: 100,
        }}
      >
        <SidebarInner />
      </aside>

      {/* ── Mobile overlay + drawer ── */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[1500] lg:hidden"
          onClick={() => setMobileOpen(false)}
          style={{ background: 'rgba(3,8,16,0.75)', backdropFilter: 'blur(4px)' }}
        />
      )}
      <aside
        className="fixed left-0 top-0 h-full lg:hidden"
        style={{
          width: 260, zIndex: 1600,
          borderRight: '1px solid rgba(255,255,255,0.1)',
          background: 'linear-gradient(180deg, #0A1424 0%, #060D1A 100%)',
          transform: mobileOpen ? 'translateX(0)' : 'translateX(-100%)',
          transition: 'transform 0.4s ease',
          boxShadow: mobileOpen ? '0 0 40px rgba(0,0,0,0.6)' : 'none',
        }}
      >
        <SidebarInner mobile />
      </aside>

      {/* ── Main content ── */}
      <div className="flex min-h-dvh min-w-0 flex-1 flex-col">

        {/* Top bar */}
        <header
          className="sticky top-0 z-[1200] flex h-16 items-center justify-between gap-3 px-4 backdrop-blur-xl sm:px-6"
          style={{
            borderBottom: '1px solid rgba(255,255,255,0.07)',
            background: 'rgba(6,13,26,0.92)',
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(v => !v)}
              aria-label={mobileOpen ? 'Close nav menu' : 'Open nav menu'}
              aria-expanded={mobileOpen}
              className="flex h-11 w-11 items-center justify-center rounded-lg transition-colors lg:hidden"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#8AA3C0' }}
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden items-center gap-1.5 sm:flex" style={{ color: '#8AA3C0', fontSize: 12 }}>
              <Zap className="h-3 w-3" style={{ color: '#3B82F6' }} />
              <span className="font-semibold uppercase tracking-[0.16em]">Vefixx</span>
              <span style={{ color: '#1A2D48' }}>/</span>
              <span className="font-medium" style={{ color: '#C8D8EC' }}>{PAGE_LABELS[tab]}</span>
            </div>
            <div className="font-display text-sm font-semibold sm:hidden" style={{ color: '#F0F5FF' }}>{PAGE_LABELS[tab]}</div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <span
              className="hidden items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold sm:inline-flex"
              style={{ background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.3)', color: '#F87171' }}
            >
              <Shield className="h-3 w-3" /> SUPER ADMIN
            </span>
            <div
              className="mono rounded-lg px-2.5 py-1.5 text-[11px]"
              style={{ border: '1px solid rgba(255,255,255,0.08)', background: 'rgba(255,255,255,0.03)', color: '#8AA3C0' }}
            >
              {timeStr} <span style={{ color: '#8AA3C0' }}>IST</span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto w-full max-w-[1480px]">

            {/* ── Overview ── */}
            {tab === 'overview' && (
              <>
                <PageHeader
                  eyebrow="Platform"
                  title={`${morningGreeting()}, ${firstName}`}
                  subtitle="Manage every company, subscription plan and payment on Vefixx"
                  actions={
                    <button type="button" className="btn btn-primary" onClick={refreshCurrent} disabled={loading}>
                      {loading ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
                      Refresh
                    </button>
                  }
                />

                {notice && (
                  <div className="mb-4 flex items-center gap-2 rounded-xl px-4 py-3 text-sm" style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)', color: '#86EFAC' }} role="status">
                    <CheckCircle2 className="h-4 w-4" /> {notice}
                  </div>
                )}
                {error && <ErrorBanner message={error} onRetry={refreshCurrent} />}

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <KpiCard loading={loading && !stats} label="Total companies" value={String(stats?.total_companies ?? 0)} sub={`${stats?.active_companies ?? 0} active · ${stats?.trial_companies ?? 0} on trial`} icon={<Building2 className="h-[18px] w-[18px]" />} accent="blue" delay={0} onClick={() => setTab('companies')} />
                  <KpiCard loading={loading && !stats} label="Total employees" value={String(stats?.total_employees ?? 0)} sub={`${stats?.total_admins ?? 0} company admins · ${stats?.total_sites ?? 0} sites`} icon={<Users className="h-[18px] w-[18px]" />} accent="cyan" delay={0.05} />
                  <KpiCard loading={loading && !stats} label="Active subscriptions" value={String(stats?.active_subscriptions ?? 0)} sub={`${stats?.expired_companies ?? 0} expired`} icon={<TrendingUp className="h-[18px] w-[18px]" />} accent="blue" delay={0.1} onClick={() => setTab('plans')} />
                  <KpiCard loading={loading && !stats} label="Total revenue" value={fmtCurrency(stats?.total_revenue ?? 0, 0)} sub={`${stats?.paid_orders ?? 0} paid orders · ${stats?.pending_orders ?? 0} pending`} icon={<Wallet className="h-[18px] w-[18px]" />} accent="amber" delay={0.15} onClick={() => setTab('payments')} />
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <KpiCard loading={loading && !stats} label="Paid orders" value={String(stats?.paid_orders ?? 0)} icon={<CreditCard className="h-[18px] w-[18px]" />} accent="cyan" delay={0.2} onClick={() => setTab('payments')} />
                  <KpiCard loading={loading && !stats} label="Pending payments" value={String(stats?.pending_orders ?? 0)} icon={<AlertCircle className="h-[18px] w-[18px]" />} accent="coral" delay={0.25} onClick={() => setTab('payments')} />
                  <KpiCard loading={loading && !stats} label="Invoice revenue" value={fmtCurrency(stats?.invoice_revenue ?? 0, 0)} sub={`${stats?.pending_invoices ?? 0} unpaid invoices`} icon={<Layers className="h-[18px] w-[18px]" />} accent="amber" delay={0.3} onClick={() => setTab('payments')} />
                  <KpiCard loading={loading && !stats} label="Active companies" value={String(companies.filter(c => c.is_active).length)} sub="Open Companies to manage" icon={<Building2 className="h-[18px] w-[18px]" />} accent="blue" delay={0.35} onClick={() => setTab('companies')} />
                </div>

                <div className="panel mt-5 flex flex-wrap items-center justify-between gap-3 p-5">
                  <div>
                    <h2 className="font-display text-base font-semibold" style={{ color: '#F0F5FF' }}>Quick actions</h2>
                    <p className="mt-0.5 text-xs" style={{ color: '#8AA3C0' }}>Jump straight to the tool you need.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn btn-ghost btn-sm" onClick={() => setTab('companies')}><Building2 className="h-3.5 w-3.5" /> Manage companies</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setTab('plans')}><Layers className="h-3.5 w-3.5" /> Edit plans</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => setTab('payments')}><CreditCard className="h-3.5 w-3.5" /> View billing</button>
                  </div>
                </div>
              </>
            )}

            {/* ── Companies ── */}
            {tab === 'companies' && (
              <>
                <PageHeader
                  eyebrow="Platform"
                  title="Companies"
                  subtitle={`${companies.length} registered compan${companies.length === 1 ? 'y' : 'ies'} on Vefixx`}
                  actions={
                    <button type="button" className="btn btn-ghost" onClick={refreshCurrent} disabled={loading}>
                      {loading ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
                      Refresh
                    </button>
                  }
                />
                {notice && (
                  <div className="mb-4 flex items-center gap-2 rounded-xl px-4 py-3 text-sm" style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)', color: '#86EFAC' }} role="status">
                    <CheckCircle2 className="h-4 w-4" /> {notice}
                  </div>
                )}
                {error && <ErrorBanner message={error} onRetry={refreshCurrent} />}

                <div className="panel overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                    <div>
                      <h2 className="font-display text-base font-semibold" style={{ color: '#F0F5FF' }}>Registered companies</h2>
                      <p className="mt-0.5 text-xs" style={{ color: '#8AA3C0' }}>{filteredCompanies.length} of {companies.length} shown</p>
                    </div>
                    <div className="relative w-full sm:w-72">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" style={{ color: '#8AA3C0' }} />
                      <input className="field pl-9" placeholder="Search name, email, phone…" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search companies" />
                    </div>
                  </div>
                  {loading && !companies.length ? (
                    <div className="p-6 space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>
                  ) : filteredCompanies.length === 0 ? (
                    <EmptyState icon={<Building2 className="h-5 w-5" />} title={companies.length ? 'No matching companies' : 'No companies yet'} message={companies.length ? 'Try a different search.' : 'Companies appear here after they register.'} />
                  ) : (
                    <div className="overflow-x-auto scroll-thin border-t border-white/[0.06]">
                      <table className="table-base min-w-[880px]">
                        <thead><tr>
                          <th>Company</th><th>Plan</th><th>Employees</th><th>Expires</th><th>Revenue</th><th>Status</th><th>Actions</th>
                        </tr></thead>
                        <tbody>
                          {filteredCompanies.map(c => (
                            <tr key={c.id}>
                              <td>
                                <div className="flex items-center gap-3">
                                  <Avatar name={c.name} size="sm" />
                                  <div className="min-w-0">
                                    <div className="truncate font-medium" style={{ color: '#F0F5FF' }}>{c.name}</div>
                                    <div className="truncate text-[11px]" style={{ color: '#8AA3C0' }}>{c.email}</div>
                                  </div>
                                </div>
                              </td>
                              <td><Badge tone={c.plan_slug === 'pro' ? 'violet' : c.plan_slug === 'growth' ? 'cyan' : 'lime'}>{c.plan_name || 'Starter'}</Badge></td>
                              <td><span style={{ color: '#C8D8EC' }}>{c.employee_count}</span></td>
                              <td><span className="mono text-[12px]" style={{ color: '#8AA3C0' }}>{fmtDate(c.plan_expires_at)}</span></td>
                              <td><span className="mono text-[12px]" style={{ color: '#C8D8EC' }}>{fmtCurrency(c.paid_revenue, 0)}</span></td>
                              <td><Badge tone={c.is_active ? 'lime' : 'coral'}>{c.is_active ? 'Active' : 'Disabled'}</Badge></td>
                              <td>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button className="btn btn-ghost btn-sm" onClick={() => { setPlanModal(c); setPlanSlug(c.plan_slug || 'growth'); setPlanMonths(12); setModalError(null); }}>Plan</button>
                                  <button className="btn btn-ghost btn-sm" onClick={() => openEditCompany(c)}><Pencil className="h-3 w-3" /> Edit</button>
                                  <button
                                    className={`btn btn-sm ${c.is_active ? 'btn-danger' : 'btn-success'}`}
                                    disabled={busy}
                                    onClick={() => void runCompanyAction({ id: c.id, action: 'toggle' }, `${c.name} ${c.is_active ? 'disabled' : 'enabled'}.`)}
                                  >
                                    {c.is_active ? 'Disable' : 'Enable'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ── Plans ── */}
            {tab === 'plans' && (
              <>
                <PageHeader
                  eyebrow="Platform"
                  title="Subscription plans"
                  subtitle="Prices, employee limits and features shown to companies."
                  actions={
                    <button type="button" className="btn btn-ghost" onClick={refreshCurrent} disabled={loading}>
                      {loading ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
                      Refresh
                    </button>
                  }
                />
                {notice && (
                  <div className="mb-4 flex items-center gap-2 rounded-xl px-4 py-3 text-sm" style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)', color: '#86EFAC' }} role="status">
                    <CheckCircle2 className="h-4 w-4" /> {notice}
                  </div>
                )}
                {error && <ErrorBanner message={error} onRetry={refreshCurrent} />}

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {loading && !plans.length ? Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="panel p-5"><Skeleton className="h-4 w-24" /><Skeleton className="mt-4 h-9 w-32" /><Skeleton className="mt-4 h-20 w-full" /></div>
                  )) : plans.map(p => {
                    const accent = planAccent[p.slug] || '#38BDF8';
                    return (
                      <div key={p.id} className="panel relative flex flex-col overflow-hidden p-5">
                        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-[#3B82F6]/80 via-transparent to-transparent" />
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-display text-lg font-semibold" style={{ color: '#F0F5FF' }}>{p.name}</div>
                            <div className="mono text-[11px] uppercase tracking-wider" style={{ color: accent }}>{p.slug}</div>
                          </div>
                          <Badge tone={p.is_active !== false ? 'lime' : 'muted'}>{p.is_active !== false ? 'Active' : 'Hidden'}</Badge>
                        </div>
                        <div className="mt-3 flex items-end gap-1">
                          <span className="font-display text-[30px] font-semibold leading-none" style={{ color: '#F0F5FF' }}>
                            {p.price_per_employee_per_month > 0 ? fmtCurrency(p.price_per_employee_per_month, 0) : 'Free'}
                          </span>
                          {p.price_per_employee_per_month > 0 && <span className="pb-0.5 text-xs" style={{ color: '#8AA3C0' }}>/ employee / month</span>}
                        </div>
                        <div className="mt-2 text-xs" style={{ color: '#8AA3C0' }}>Up to {p.max_employees > 0 ? p.max_employees : 'unlimited'} employees</div>
                        <ul className="mt-4 flex-1 space-y-2 text-sm" style={{ color: '#A8BDD4' }}>
                          {(p.features || []).map(f => <li key={f} className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: accent }} /> <span>{f}</span></li>)}
                        </ul>
                        <button className="btn btn-ghost mt-5 w-full" onClick={() => openEditPlan(p)}><Pencil className="h-3.5 w-3.5" /> Edit plan</button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* ── Billing ── */}
            {tab === 'payments' && (
              <>
                <PageHeader
                  eyebrow="Platform"
                  title="Billing"
                  subtitle="Payment orders and invoices across all companies."
                  actions={
                    <button type="button" className="btn btn-ghost" onClick={() => loadPayments()} disabled={loading}>
                      {loading ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
                      Refresh
                    </button>
                  }
                />
                {notice && (
                  <div className="mb-4 flex items-center gap-2 rounded-xl px-4 py-3 text-sm" style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)', color: '#86EFAC' }} role="status">
                    <CheckCircle2 className="h-4 w-4" /> {notice}
                  </div>
                )}
                {error && <ErrorBanner message={error} onRetry={() => loadPayments()} />}

                <div className="panel overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                    <div>
                      <h2 className="font-display text-base font-semibold" style={{ color: '#F0F5FF' }}>Payment orders</h2>
                      <p className="mt-0.5 text-xs" style={{ color: '#8AA3C0' }}>{orders.length} recent order{orders.length === 1 ? '' : 's'}</p>
                    </div>
                    <select className="field max-w-[200px]" value={orderFilter} onChange={e => setOrderFilter(e.target.value)} aria-label="Filter orders by status">
                      <option value="">All statuses</option>
                      {['paid', 'pending', 'awaiting_reconciliation', 'manual_review', 'failed', 'expired', 'cancelled'].map(s => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
                    </select>
                  </div>
                  {loading && !orders.length ? (
                    <div className="p-6 space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
                  ) : orders.length === 0 ? (
                    <EmptyState icon={<CreditCard className="h-5 w-5" />} title="No payment orders" message="Orders appear here when companies pay for a plan." />
                  ) : (
                    <div className="overflow-x-auto scroll-thin border-t border-white/[0.06]">
                      <table className="table-base min-w-[760px]">
                        <thead><tr><th>Company</th><th>Order</th><th>Plan</th><th>Months</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
                        <tbody>
                          {orders.map(o => (
                            <tr key={o.id}>
                              <td>
                                <div className="font-medium" style={{ color: '#F0F5FF' }}>{o.company_name}</div>
                                <div className="text-[11px]" style={{ color: '#8AA3C0' }}>{o.company_email || '—'}</div>
                              </td>
                              <td><span className="mono text-[11px]" style={{ color: '#A8BDD4' }}>{o.order_id || '—'}</span></td>
                              <td><span style={{ color: '#C8D8EC' }}>{o.plan_name}</span></td>
                              <td><span className="mono text-[12px]" style={{ color: '#C8D8EC' }}>{o.months ?? '—'}</span></td>
                              <td><span className="mono text-[12px] font-semibold" style={{ color: '#F0F5FF' }}>{fmtCurrency(o.amount, 0)}</span></td>
                              <td><Badge tone={orderTone(o.status)}>{o.status.replace(/_/g, ' ')}</Badge></td>
                              <td><span className="mono text-[11px]" style={{ color: '#8AA3C0' }}>{fmtDate(o.paid_at || o.created_at)}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="panel mt-5 overflow-hidden">
                  <div className="px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
                    <h2 className="font-display text-base font-semibold" style={{ color: '#F0F5FF' }}>Invoices</h2>
                    <p className="mt-0.5 text-xs" style={{ color: '#8AA3C0' }}>{invoices.length} recent invoice{invoices.length === 1 ? '' : 's'}</p>
                  </div>
                  {invoices.length === 0 ? (
                    <EmptyState icon={<Layers className="h-5 w-5" />} title="No invoices" message="Monthly invoices will show here once they are generated." />
                  ) : (
                    <div className="overflow-x-auto scroll-thin border-t border-white/[0.06]">
                      <table className="table-base min-w-[680px]">
                        <thead><tr><th>Company</th><th>Month</th><th>Employees</th><th>Amount</th><th>Status</th><th>Paid on</th></tr></thead>
                        <tbody>
                          {invoices.map(i => (
                            <tr key={i.id}>
                              <td><span className="font-medium" style={{ color: '#F0F5FF' }}>{i.company_name}</span></td>
                              <td><span className="mono text-[12px]" style={{ color: '#C8D8EC' }}>{i.billing_month ? String(i.billing_month).slice(0, 7) : '—'}</span></td>
                              <td><span className="mono text-[12px]" style={{ color: '#C8D8EC' }}>{i.employee_count ?? '—'}</span></td>
                              <td><span className="mono text-[12px] font-semibold" style={{ color: '#F0F5FF' }}>{fmtCurrency(i.amount, 0)}</span></td>
                              <td><Badge tone={orderTone(i.status)}>{i.status}</Badge></td>
                              <td><span className="mono text-[11px]" style={{ color: '#8AA3C0' }}>{fmtDate(i.paid_at)}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* ── Account ── */}
            {tab === 'account' && (
              <>
                <PageHeader
                  eyebrow="Platform"
                  title="Account"
                  subtitle="Your super admin profile and security."
                />
                {notice && (
                  <div className="mb-4 flex items-center gap-2 rounded-xl px-4 py-3 text-sm" style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)', color: '#86EFAC' }} role="status">
                    <CheckCircle2 className="h-4 w-4" /> {notice}
                  </div>
                )}
                {error && <ErrorBanner message={error} onRetry={refreshCurrent} />}

                <div className="grid gap-5 lg:grid-cols-2">
                  <form className="panel p-5 space-y-4" onSubmit={saveProfile}>
                    <div>
                      <h2 className="font-display text-base font-semibold" style={{ color: '#F0F5FF' }}>Profile</h2>
                      <p className="mt-0.5 text-xs" style={{ color: '#8AA3C0' }}>Signed in as {account?.email || accountEmail}</p>
                    </div>
                    <div>
                      <label className="label" htmlFor="super-name">Full name</label>
                      <input id="super-name" className="field" value={profileName} onChange={e => setProfileName(e.target.value)} required minLength={2} maxLength={80} />
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />} Save profile</button>
                  </form>

                  <form className="panel p-5 space-y-4" onSubmit={changePassword}>
                    <div>
                      <h2 className="font-display text-base font-semibold" style={{ color: '#F0F5FF' }}>Change password</h2>
                      <p className="mt-0.5 text-xs" style={{ color: '#8AA3C0' }}>Use at least 8 characters with a letter and a number.</p>
                    </div>
                    <div>
                      <label className="label" htmlFor="super-cur">Current password</label>
                      <input id="super-cur" className="field" type="password" autoComplete="current-password" value={pwdForm.current} onChange={e => setPwdForm(f => ({ ...f, current: e.target.value }))} required />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label" htmlFor="super-new">New password</label>
                        <input id="super-new" className="field" type="password" autoComplete="new-password" value={pwdForm.next} onChange={e => setPwdForm(f => ({ ...f, next: e.target.value }))} required minLength={8} />
                      </div>
                      <div>
                        <label className="label" htmlFor="super-confirm">Confirm password</label>
                        <input id="super-confirm" className="field" type="password" autoComplete="new-password" value={pwdForm.confirm} onChange={e => setPwdForm(f => ({ ...f, confirm: e.target.value }))} required minLength={8} />
                      </div>
                    </div>
                    <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <Spinner className="h-4 w-4" />} Update password</button>
                  </form>

                  <form className="panel p-5 space-y-4 lg:col-span-2" onSubmit={createAdmin}>
                    <div>
                      <h2 className="font-display text-base font-semibold" style={{ color: '#F0F5FF' }}>Add another super admin</h2>
                      <p className="mt-0.5 text-xs" style={{ color: '#8AA3C0' }}>Give a trusted person full platform access.</p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="label" htmlFor="new-admin-email">Email</label>
                        <input id="new-admin-email" className="field" type="email" value={newAdmin.email} onChange={e => setNewAdmin(a => ({ ...a, email: e.target.value }))} required />
                      </div>
                      <div>
                        <label className="label" htmlFor="new-admin-name">Full name</label>
                        <input id="new-admin-name" className="field" value={newAdmin.full_name} onChange={e => setNewAdmin(a => ({ ...a, full_name: e.target.value }))} required minLength={2} />
                      </div>
                      <div>
                        <label className="label" htmlFor="new-admin-pass">Temporary password</label>
                        <input id="new-admin-pass" className="field" type="password" autoComplete="new-password" value={newAdmin.password} onChange={e => setNewAdmin(a => ({ ...a, password: e.target.value }))} required minLength={8} />
                      </div>
                    </div>
                    <button type="submit" className="btn btn-ghost" disabled={busy}>{busy && <Spinner className="h-4 w-4" />} Create super admin</button>
                  </form>
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Plan modal */}
      <Modal open={!!planModal} onClose={() => setPlanModal(null)} title={`Manage plan — ${planModal?.name}`} maxWidth="max-w-md">
        <div className="space-y-4">
          {modalError && <div className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm" style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', color: '#FCA5A5' }} role="alert"><XCircle className="mt-0.5 h-4 w-4 shrink-0" />{modalError}</div>}
          <div>
            <label className="label" htmlFor="company-plan">Plan</label>
            <select id="company-plan" className="field" value={planSlug} onChange={e => setPlanSlug(e.target.value)}>
              {plans.map(p => (
                <option key={p.id} value={p.slug}>
                  {p.name} ({p.price_per_employee_per_month > 0 ? `₹${p.price_per_employee_per_month}/emp/mo` : 'Free'}{p.max_employees > 0 ? ` — ${p.max_employees} employees` : ' — Unlimited'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="company-months">Duration (months)</label>
            <select id="company-months" className="field" value={planMonths} onChange={e => setPlanMonths(Number(e.target.value))}>
              {[1, 3, 6, 12, 24].map(m => <option key={m} value={m}>{m} month{m > 1 ? 's' : ''}</option>)}
            </select>
          </div>
          <p className="text-xs" style={{ color: '#8AA3C0' }}>Applying a plan also re-enables the company account.</p>
          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost" onClick={() => setPlanModal(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => planModal && void runCompanyAction({ id: planModal.id, action: 'plan', plan_slug: planSlug, months: planMonths }, `${planModal.name} moved to ${planSlug} for ${planMonths} month${planMonths > 1 ? 's' : ''}.`)}>
              {busy && <Spinner />} Apply plan
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit company modal */}
      <Modal open={!!editCompany} onClose={() => setEditCompany(null)} title={`Edit company — ${editCompany?.name ?? ''}`} maxWidth="max-w-lg">
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); if (editCompany) void runCompanyAction({ id: editCompany.id, action: 'update', name: editForm.name.trim(), email: editForm.email.trim(), phone: editForm.phone.trim() || null, industry: editForm.industry.trim() || null, is_active: editForm.is_active, extend_trial_days: Number(editForm.extend_trial_days) || 0 }, `${editForm.name} updated.`); }}>
          {modalError && <div className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm" style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', color: '#FCA5A5' }} role="alert"><XCircle className="mt-0.5 h-4 w-4 shrink-0" />{modalError}</div>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="edit-name">Company name</label>
              <input id="edit-name" className="field" value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} required minLength={2} maxLength={100} />
            </div>
            <div>
              <label className="label" htmlFor="edit-email">Login email</label>
              <input id="edit-email" className="field" type="email" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} required />
            </div>
            <div>
              <label className="label" htmlFor="edit-phone">Phone</label>
              <input id="edit-phone" className="field" value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))} maxLength={30} />
            </div>
            <div>
              <label className="label" htmlFor="edit-industry">Industry</label>
              <input id="edit-industry" className="field" value={editForm.industry} onChange={e => setEditForm(f => ({ ...f, industry: e.target.value }))} maxLength={80} />
            </div>
            <div>
              <label className="label" htmlFor="edit-trial">Extend trial / plan (days)</label>
              <input id="edit-trial" className="field" type="number" min={0} max={90} value={editForm.extend_trial_days} onChange={e => setEditForm(f => ({ ...f, extend_trial_days: Number(e.target.value) }))} />
            </div>
            <div>
              <label className="label" htmlFor="edit-active">Account status</label>
              <select id="edit-active" className="field" value={editForm.is_active ? 'active' : 'disabled'} onChange={e => setEditForm(f => ({ ...f, is_active: e.target.value === 'active' }))}>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setEditCompany(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy && <Spinner />} Save changes</button>
          </div>
        </form>
      </Modal>

      {/* Edit plan modal */}
      <Modal open={!!editPlan} onClose={() => setEditPlan(null)} title={`Edit plan — ${editPlan?.name ?? ''}`} maxWidth="max-w-md">
        <div className="space-y-4">
          {modalError && <div className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm" style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', color: '#FCA5A5' }} role="alert"><XCircle className="mt-0.5 h-4 w-4 shrink-0" />{modalError}</div>}
          <div>
            <label className="label" htmlFor="plan-name">Plan name</label>
            <input id="plan-name" className="field" value={planForm.name} onChange={e => setPlanForm(f => ({ ...f, name: e.target.value }))} required minLength={2} maxLength={60} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="plan-price">Price per employee / month (₹)</label>
              <input id="plan-price" className="field" type="number" min={0} step="0.01" value={planForm.price} onChange={e => setPlanForm(f => ({ ...f, price: e.target.value }))} required />
            </div>
            <div>
              <label className="label" htmlFor="plan-max">Max employees (0 = unlimited)</label>
              <input id="plan-max" className="field" type="number" min={0} value={planForm.max_employees} onChange={e => setPlanForm(f => ({ ...f, max_employees: e.target.value }))} required />
            </div>
          </div>
          <div>
            <label className="label" htmlFor="plan-features">Features (one per line)</label>
            <textarea id="plan-features" className="field h-28 resize-none" value={planForm.features} onChange={e => setPlanForm(f => ({ ...f, features: e.target.value }))} />
          </div>
          <div>
            <label className="label" htmlFor="plan-active">Visibility</label>
            <select id="plan-active" className="field" value={planForm.is_active ? 'active' : 'hidden'} onChange={e => setPlanForm(f => ({ ...f, is_active: e.target.value === 'active' }))}>
              <option value="active">Active — shown to companies</option>
              <option value="hidden">Hidden</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost" onClick={() => setEditPlan(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={busy} onClick={() => void savePlan()}>{busy && <Spinner />} Save plan</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
