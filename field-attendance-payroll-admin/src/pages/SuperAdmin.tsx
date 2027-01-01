import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Building2, Eye, EyeOff, Lock, Mail, RefreshCw, Shield, TrendingUp, Users, Wallet } from 'lucide-react';
import { api, errorMessage, getToken, setToken } from '../lib/api';
import { fmtCurrency } from '../lib/format';
import { Avatar, Badge, EmptyState, ErrorBanner, Modal, PageHeader, Skeleton, Spinner } from '../components/ui';
import { Logo } from '../components/Layout';

const SUPER_TOKEN_KEY = 'vefixx_super_token';

function getSuperToken() { return localStorage.getItem(SUPER_TOKEN_KEY); }
function setSuperToken(t: string | null) { t ? localStorage.setItem(SUPER_TOKEN_KEY, t) : localStorage.removeItem(SUPER_TOKEN_KEY); }

function superApi<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getSuperToken();
  const headers: Record<string, string> = { ...(options.headers as Record<string, string> | undefined) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  return fetch(path, { ...options, headers }).then(async r => {
    const data = await r.json();
    if (!r.ok) throw new Error(data.message || data.error || 'Request failed');
    return data as T;
  });
}

type Stats = { total_companies: number; total_employees: number; total_revenue: number; active_subscriptions: number };
type Company = { id: number; name: string; email: string; slug: string; industry: string; plan_name: string; plan_slug: string; employee_count: number; is_active: boolean; plan_expires_at: string; created_at: string };

function LoginScreen({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState('admin@vefixx.in');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError(null);
    try {
      const res = await superApi<{ token: string }>('/api/super/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      setSuperToken(res.token);
      onLogin();
    } catch(err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-5" style={{ background: '#060D1A' }}>
      <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }} className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-center gap-3">
          <Logo />
          <div className="h-8 w-px" style={{ background:'rgba(255,255,255,0.1)' }} />
          <div className="flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold" style={{ background:'rgba(248,113,113,0.12)', border:'1px solid rgba(248,113,113,0.3)', color:'#F87171' }}>
            <Shield className="h-3 w-3" /> SUPER ADMIN
          </div>
        </div>
        <div className="panel p-8">
          <h2 className="mb-6 font-display text-xl font-semibold" style={{ color:'#F0F5FF' }}>Platform Admin Login</h2>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="label">Email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: '#8AA3C0' }} />
                <input className="field pl-10" type="email" value={email} onChange={e=>setEmail(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="label">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: '#8AA3C0' }} />
                <input className="field pl-10 pr-11" type={showPwd?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••" />
                <button type="button" onClick={()=>setShowPwd(v=>!v)} className="absolute right-3 top-1/2 -translate-y-1/2 p-1" style={{ color: '#8AA3C0' }}>
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            {error && <div className="flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm" style={{ background:'rgba(248,113,113,0.08)', border:'1px solid rgba(248,113,113,0.3)', color:'#FCA5A5' }}><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />{error}</div>}
            <button type="submit" className="btn btn-primary h-11 w-full" disabled={loading}>
              {loading && <Spinner className="h-4 w-4" />} Sign in <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
}

export default function SuperAdmin() {
  const [loggedIn, setLoggedIn] = useState(!!getSuperToken());
  const [stats, setStats] = useState<Stats | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [planModal, setPlanModal] = useState<Company | null>(null);
  const [planSlug, setPlanSlug] = useState('growth');
  const [planMonths, setPlanMonths] = useState(12);
  const [planLoading, setPlanLoading] = useState(false);

  const load = useCallback(async () => {
    if (!loggedIn) return;
    setLoading(true);
    try {
      const [s, c] = await Promise.all([
        superApi<Stats>('/api/super/stats'),
        superApi<{ companies: Company[] }>('/api/super/companies'),
      ]);
      setStats(s);
      setCompanies(c.companies);
    } catch(err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }, [loggedIn]);

  useEffect(() => { load(); }, [load]);

  if (!loggedIn) return <LoginScreen onLogin={() => setLoggedIn(true)} />;

  const updatePlan = async () => {
    if (!planModal) return;
    setPlanLoading(true);
    try {
      await superApi(`/api/super/companies/${planModal.id}/plan`, { method:'PUT', body: JSON.stringify({ plan_slug: planSlug, months: planMonths }) });
      setPlanModal(null);
      load();
    } catch(err) { setError(errorMessage(err)); }
    finally { setPlanLoading(false); }
  };

  const toggleActive = async (c: Company) => {
    await superApi(`/api/super/companies/${c.id}/toggle`, { method:'PUT' });
    load();
  };

  const planColor: Record<string, string> = { starter:'#22C55E', growth:'#3B82F6', pro:'#8B5CF6' };

  return (
    <div className="min-h-screen" style={{ background:'#060D1A' }}>
      {/* Top bar */}
      <header className="sticky top-0 z-50 flex h-14 items-center justify-between gap-4 px-6 backdrop-blur-xl" style={{ borderBottom:'1px solid rgba(255,255,255,0.07)', background:'rgba(6,13,26,0.9)' }}>
        <div className="flex items-center gap-3">
          <Logo />
          <div className="hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold sm:flex" style={{ background:'rgba(248,113,113,0.12)', border:'1px solid rgba(248,113,113,0.3)', color:'#F87171' }}>
            <Shield className="h-3 w-3" /> SUPER ADMIN
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button className="btn btn-ghost btn-sm" onClick={load}><RefreshCw className="h-3.5 w-3.5" /></button>
          <button className="btn btn-ghost btn-sm" onClick={() => { setSuperToken(null); setLoggedIn(false); }}>Sign out</button>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1400px] px-6 py-8">
        <PageHeader eyebrow="Platform Management" title="VeFixx Super Admin" subtitle="Manage all companies, subscriptions and billing" />

        {error && <ErrorBanner message={error} onRetry={load} />}

        {/* Stats */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {loading ? Array.from({length:4}).map((_,i) => <div key={i} className="panel p-5"><Skeleton className="h-3 w-24" /><Skeleton className="mt-4 h-9 w-28" /></div>) : stats && [
            { label:'Total Companies', value: stats.total_companies, icon:<Building2 className="h-5 w-5"/>, color:'#3B82F6' },
            { label:'Total Employees', value: stats.total_employees, icon:<Users className="h-5 w-5"/>, color:'#22C55E' },
            { label:'Active Subscriptions', value: stats.active_subscriptions, icon:<TrendingUp className="h-5 w-5"/>, color:'#8B5CF6' },
            { label:'Total Revenue', value: fmtCurrency(stats.total_revenue), icon:<Wallet className="h-5 w-5"/>, color:'#FBBF24' },
          ].map(s => (
            <div key={s.label} className="panel p-5">
              <div className="flex items-center justify-between">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: '#8AA3C0' }}>{s.label}</div>
                <div className="grid h-9 w-9 place-items-center rounded-xl" style={{ background:`${s.color}18`, border:`1px solid ${s.color}30`, color:s.color }}>{s.icon}</div>
              </div>
              <div className="mt-3 font-display text-[32px] font-semibold leading-none" style={{ color:'#F0F5FF' }}>{s.value}</div>
            </div>
          ))}
        </div>

        {/* Companies table */}
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-6 py-4" style={{ borderBottom:'1px solid rgba(255,255,255,0.07)' }}>
            <h2 className="font-display text-base font-semibold" style={{ color:'#F0F5FF' }}>Registered Companies</h2>
            <span className="text-sm" style={{ color: '#8AA3C0' }}>{companies.length} total</span>
          </div>
          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({length:5}).map((_,i) => <Skeleton key={i} className="h-14 w-full" />)}
            </div>
          ) : companies.length === 0 ? (
            <EmptyState icon={<Building2 className="h-5 w-5"/>} title="No companies yet" message="Companies appear here after they register." />
          ) : (
            <div className="overflow-x-auto scroll-thin">
              <table className="table-base">
                <thead><tr>
                  <th>Company</th><th>Plan</th><th>Employees</th><th>Expires</th><th>Status</th><th>Actions</th>
                </tr></thead>
                <tbody>
                  {companies.map(c => (
                    <tr key={c.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          <Avatar name={c.name} size="sm" />
                          <div>
                            <div className="font-medium" style={{ color:'#F0F5FF' }}>{c.name}</div>
                            <div className="text-[11px]" style={{ color: '#8AA3C0' }}>{c.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge tone={c.plan_slug === 'pro' ? 'violet' : c.plan_slug === 'growth' ? 'cyan' : 'lime'}>
                          {c.plan_name ?? 'Starter'}
                        </Badge>
                      </td>
                      <td><span style={{ color:'#C8D8EC' }}>{c.employee_count}</span></td>
                      <td><span className="mono text-[12px]" style={{ color: '#8AA3C0' }}>
                        {c.plan_expires_at ? new Date(c.plan_expires_at).toLocaleDateString('en-IN') : '—'}
                      </span></td>
                      <td>
                        <Badge tone={c.is_active ? 'lime' : 'coral'}>{c.is_active ? 'Active' : 'Disabled'}</Badge>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <button className="btn btn-ghost btn-sm" onClick={() => { setPlanModal(c); setPlanSlug(c.plan_slug ?? 'growth'); }}>Manage Plan</button>
                          <button className={`btn btn-sm ${c.is_active ? 'btn-danger' : 'btn-success'}`} onClick={() => toggleActive(c)}>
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
      </main>

      {/* Plan modal */}
      <Modal open={!!planModal} onClose={() => setPlanModal(null)} title={`Manage Plan — ${planModal?.name}`} maxWidth="max-w-md">
        <div className="space-y-4">
          <div>
            <label className="label">Plan</label>
            <select className="field" value={planSlug} onChange={e=>setPlanSlug(e.target.value)}>
              <option value="starter">Starter (Free — 25 employees)</option>
              <option value="growth">Growth (₹15/emp/mo — 200 employees)</option>
              <option value="pro">Pro (₹30/emp/mo — Unlimited)</option>
            </select>
          </div>
          <div>
            <label className="label">Duration (months)</label>
            <select className="field" value={planMonths} onChange={e=>setPlanMonths(Number(e.target.value))}>
              {[1,3,6,12,24].map(m => <option key={m} value={m}>{m} month{m>1?'s':''}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost" onClick={() => setPlanModal(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={updatePlan} disabled={planLoading}>
              {planLoading && <Spinner />} Apply Plan
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
