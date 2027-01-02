import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Mail,
  Pencil,
  RefreshCw,
  Search,
  Shield,
  TrendingUp,
  UserCog,
  Users,
  Wallet,
  XCircle,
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

const TABS = [
  { id: 'overview', label: 'Overview', icon: Shield },
  { id: 'companies', label: 'Companies', icon: Building2 },
  { id: 'plans', label: 'Plans', icon: Layers },
  { id: 'payments', label: 'Billing', icon: CreditCard },
  { id: 'account', label: 'Account', icon: UserCog },
] as const;
type TabId = (typeof TABS)[number]['id'];

function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

function morningGreeting() {
  return new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 17 ? 'Good afternoon' : 'Good evening';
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
    <div className="min-h-screen flex items-center justify-center px-5" style={{ background: '#060D1A' }}>
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-center gap-3">
          <Logo />
          <div className="h-8 w-px" style={{ background: 'rgba(255,255,255,0.1)' }} />
          <div className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold" style={{ background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.3)', color: '#F87171' }}>
            <Shield className="h-3 w-3" /> SUPER ADMIN
          </div>
        </div>
        <div className="panel p-8">
          <h1 className="mb-1 font-display text-xl font-semibold" style={{ color: '#F0F5FF' }}>Platform Admin Login</h1>
          <p className="mb-6 text-sm" style={{ color: '#8AA3C0' }}>Manage companies, plans and billing across Vefixx.</p>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="label" htmlFor="super-email">Email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: '#8AA3C0' }} />
                <input id="super-email" className="field pl-10" type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="super-password">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: '#8AA3C0' }} />
                <input id="super-password" className="field pl-10 pr-11" type={showPwd ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required />
                <button type="button" onClick={() => setShowPwd(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1" style={{ color: '#8AA3C0' }} aria-label={showPwd ? 'Hide password' : 'Show password'}>
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {error && <div className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm" style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', color: '#FCA5A5' }} role="alert"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />{error}</div>}
            <button type="submit" className="btn btn-primary h-11 w-full" disabled={loading}>
              {loading && <Spinner className="h-4 w-4" />} Sign in <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, icon, color, loading }: { label: string; value: string; sub?: string; icon: React.ReactNode; color: string; loading?: boolean }) {
  if (loading) {
    return <div className="panel p-5"><Skeleton className="h-3 w-24" /><Skeleton className="mt-4 h-8 w-28" /></div>;
  }
  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: '#8AA3C0' }}>{label}</div>
        <div className="grid h-9 w-9 place-items-center rounded-xl" style={{ background: `${color}18`, border: `1px solid ${color}30`, color }}>{icon}</div>
      </div>
      <div className="mt-3 font-display text-[30px] font-semibold leading-none" style={{ color: '#F0F5FF' }}>{value}</div>
      {sub && <div className="mt-2 text-xs" style={{ color: '#8AA3C0' }}>{sub}</div>}
    </div>
  );
}

export default function SuperAdmin() {
  const [loggedIn, setLoggedIn] = useState(!!getSuperToken());
  const [accountEmail, setAccountEmail] = useState(localStorage.getItem(SUPER_EMAIL_KEY) || '');
  const [tab, setTab] = useState<TabId>('overview');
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

  return (
    <div className="min-h-screen" style={{ background: '#060D1A' }}>
      <header className="sticky top-0 z-50 flex h-14 items-center justify-between gap-4 px-4 backdrop-blur-xl sm:px-6" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', background: 'rgba(6,13,26,0.9)' }}>
        <div className="flex items-center gap-3">
          <Logo />
          <div className="hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold sm:flex" style={{ background: 'rgba(248,113,113,0.12)', border: '1px solid rgba(248,113,113,0.3)', color: '#F87171' }}>
            <Shield className="h-3 w-3" /> SUPER ADMIN
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="hidden text-xs md:inline" style={{ color: '#8AA3C0' }}>{accountEmail}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => { void loadCore(); if (tab === 'payments') void loadPayments(); }} aria-label="Refresh data">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
          <button className="btn btn-ghost btn-sm" onClick={logout}>Sign out</button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
        <PageHeader
          eyebrow="Platform Management"
          title={`${morningGreeting()}, ${account?.full_name?.split(' ')[0] || 'Admin'}`}
          subtitle="Manage every company, subscription plan and payment on Vefixx"
          actions={
            <div className="flex flex-wrap items-center gap-1 rounded-2xl p-1" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
              {TABS.map(t => {
                const Icon = t.icon;
                const activeTab = tab === t.id;
                return (
                  <button key={t.id} onClick={() => { setTab(t.id); setError(null); }}
                    className={`btn btn-sm inline-flex items-center gap-1.5 rounded-xl ${activeTab ? 'btn-primary' : 'btn-ghost'}`}
                    aria-pressed={activeTab}>
                    <Icon className="h-3.5 w-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>
          }
        />

        {notice && (
          <div className="mb-4 flex items-center gap-2 rounded-xl px-4 py-3 text-sm" style={{ background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.25)', color: '#86EFAC' }} role="status">
            <CheckCircle2 className="h-4 w-4" /> {notice}
          </div>
        )}
        {error && <ErrorBanner message={error} onRetry={() => { void loadCore(); if (tab === 'payments') void loadPayments(); }} />}

        {/* ── Overview ── */}
        {tab === 'overview' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard loading={loading && !stats} label="Total companies" value={String(stats?.total_companies ?? 0)} sub={`${stats?.active_companies ?? 0} active · ${stats?.trial_companies ?? 0} on trial`} icon={<Building2 className="h-5 w-5" />} color="#3B82F6" />
              <StatCard loading={loading && !stats} label="Total employees" value={String(stats?.total_employees ?? 0)} sub={`${stats?.total_admins ?? 0} company admins · ${stats?.total_sites ?? 0} sites`} icon={<Users className="h-5 w-5" />} color="#22C55E" />
              <StatCard loading={loading && !stats} label="Active subscriptions" value={String(stats?.active_subscriptions ?? 0)} sub={`${stats?.expired_companies ?? 0} expired`} icon={<TrendingUp className="h-5 w-5" />} color="#8B5CF6" />
              <StatCard loading={loading && !stats} label="Total revenue" value={fmtCurrency(stats?.total_revenue ?? 0, 0)} sub={`${stats?.paid_orders ?? 0} paid orders · ${stats?.pending_orders ?? 0} pending`} icon={<Wallet className="h-5 w-5" />} color="#FBBF24" />
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard loading={loading && !stats} label="Paid orders" value={String(stats?.paid_orders ?? 0)} icon={<CreditCard className="h-5 w-5" />} color="#38BDF8" />
              <StatCard loading={loading && !stats} label="Pending payments" value={String(stats?.pending_orders ?? 0)} icon={<AlertCircle className="h-5 w-5" />} color="#F87171" />
              <StatCard loading={loading && !stats} label="Invoice revenue" value={fmtCurrency(stats?.invoice_revenue ?? 0, 0)} sub={`${stats?.pending_invoices ?? 0} unpaid invoices`} icon={<Layers className="h-5 w-5" />} color="#A78BFA" />
              <StatCard loading={loading && !stats} label="Top companies" value={String(companies.filter(c => c.is_active).length)} sub="Open the Companies tab to manage" icon={<Building2 className="h-5 w-5" />} color="#86EFAC" />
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
              <div className="overflow-x-auto scroll-thin">
                <table className="table-base">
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
                              <div className="font-medium" style={{ color: '#F0F5FF' }}>{c.name}</div>
                              <div className="text-[11px]" style={{ color: '#8AA3C0' }}>{c.email}</div>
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
        )}

        {/* ── Plans ── */}
        {tab === 'plans' && (
          <div className="grid gap-4 md:grid-cols-3">
            {loading && !plans.length ? Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="panel p-6"><Skeleton className="h-4 w-24" /><Skeleton className="mt-4 h-9 w-32" /><Skeleton className="mt-4 h-20 w-full" /></div>
            )) : plans.map(p => {
              const accent = planAccent[p.slug] || '#38BDF8';
              return (
                <div key={p.id} className="panel p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-display text-lg font-semibold" style={{ color: '#F0F5FF' }}>{p.name}</div>
                      <div className="mono text-[11px] uppercase tracking-wider" style={{ color: accent }}>{p.slug}</div>
                    </div>
                    <Badge tone={p.is_active !== false ? 'lime' : 'muted'}>{p.is_active !== false ? 'Active' : 'Hidden'}</Badge>
                  </div>
                  <div className="mt-4 font-display text-3xl font-semibold" style={{ color: '#F0F5FF' }}>
                    {p.price_per_employee_per_month > 0 ? `${fmtCurrency(p.price_per_employee_per_month, 0)}` : 'Free'}
                    {p.price_per_employee_per_month > 0 && <span className="ml-1 text-sm font-normal" style={{ color: '#8AA3C0' }}>/ employee / month</span>}
                  </div>
                  <div className="mt-2 text-xs" style={{ color: '#8AA3C0' }}>Up to {p.max_employees > 0 ? p.max_employees : 'unlimited'} employees</div>
                  <ul className="mt-4 space-y-1.5 text-sm" style={{ color: '#C8D8EC' }}>
                    {(p.features || []).map(f => <li key={f} className="flex items-center gap-2"><CheckCircle2 className="h-3.5 w-3.5" style={{ color: accent }} /> {f}</li>)}
                  </ul>
                  <button className="btn btn-ghost mt-5 w-full" onClick={() => openEditPlan(p)}><Pencil className="h-3.5 w-3.5" /> Edit plan</button>
                </div>
              );
            })}
          </div>
        )}

        {/* ── Billing ── */}
        {tab === 'payments' && (
          <>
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
                <div className="overflow-x-auto scroll-thin">
                  <table className="table-base">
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
                <div className="overflow-x-auto scroll-thin">
                  <table className="table-base">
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
          <div className="grid gap-5 lg:grid-cols-2">
            <form className="panel p-6 space-y-4" onSubmit={saveProfile}>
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

            <form className="panel p-6 space-y-4" onSubmit={changePassword}>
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

            <form className="panel p-6 space-y-4 lg:col-span-2" onSubmit={createAdmin}>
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
        )}
      </main>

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
