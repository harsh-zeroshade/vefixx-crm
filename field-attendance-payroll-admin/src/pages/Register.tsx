import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Building2, Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, Users } from 'lucide-react';
import { Logo } from '../components/Layout';
import { Spinner } from '../components/ui';
import { api, endpoints, errorMessage } from '../lib/api';

const INDUSTRIES = [
  'Select industry…',
  'Information Technology',
  'Manufacturing',
  'Construction',
  'Logistics & Warehousing',
  'Retail',
  'Healthcare',
  'Education',
  'Hospitality & Food Service',
  'Real Estate',
  'Finance & Banking',
  'Security Services',
  'Facility Management',
  'Other',
];

export default function Register() {
  const navigate = useNavigate();
  const location = useLocation();
  // Pre-fill from landing page CTA query params
  const params   = new URLSearchParams(location.search);
  const [form, setForm] = useState({
    company_name: params.get('company') ?? '',
    email:        params.get('email')   ?? '',
    password:     '',
    phone:        '',
    industry:     '',
    employee_count_estimate: 10,
    age:          '',
    parent_phone: '',
  });
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string|null>(null);
  const [step, setStep] = useState<'form'|'parent'|'verify'|'done'>('form');
  const [parentCode, setParentCode] = useState('');
  const [parentVerifying, setParentVerifying] = useState(false);
  const [parentResending, setParentResending] = useState(false);
  const [parentNotice, setParentNotice] = useState<string|null>(null);
  const [parentPhoneMasked, setParentPhoneMasked] = useState('');
  const [parentCooldown, setParentCooldown] = useState(0);
  const [verifyEmail, setVerifyEmail] = useState('');
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState<string|null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown(c => (c <= 1 ? 0 : c - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown > 0]);

  useEffect(() => {
    if (parentCooldown <= 0) return;
    const timer = window.setInterval(() => setParentCooldown(c => (c <= 1 ? 0 : c - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [parentCooldown > 0]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement|HTMLSelectElement>) =>
    setForm(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.company_name.trim() || !form.email || !form.password) {
      setError('Company name, email and password are required.'); return;
    }
    if (form.password.length < 8) { setError('Password must be at least 8 characters.'); return; }
    const ageNum = Number(form.age);
    if (!form.age || !Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
      setError('Enter your age (a whole number from 1 to 120).'); return;
    }
    if (ageNum < 18) {
      const digits = form.parent_phone.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) {
        setError('Parent or guardian phone number is required for age under 18.'); return;
      }
    }
    setSubmitting(true);
    try {
      const res = await api<{
        parent_verification_required?: boolean;
        parent_phone?: string | null;
      }>('/api/company/register', {
        method:'POST',
        body: JSON.stringify({ ...form, age: ageNum }),
        headers:{'Content-Type':'application/json'},
      });
      setVerifyEmail(form.email.trim().toLowerCase());
      setCode('');
      setNotice(null);
      if (res.parent_verification_required) {
        setParentPhoneMasked(res.parent_phone ?? '');
        setParentCode('');
        setParentNotice(null);
        setStep('parent');
        setParentCooldown(45);
      } else {
        setStep('verify');
        setCooldown(45);
      }
    } catch(err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleParentVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(parentCode.trim())) { setError('Enter the 6-digit OTP sent to the parent number.'); return; }
    setParentVerifying(true);
    try {
      await api('/api/auth/parent/verify', {
        method: 'POST',
        body: JSON.stringify({ email: verifyEmail, code: parentCode.trim() }),
        headers: { 'Content-Type': 'application/json' },
      });
      setCode('');
      setNotice(null);
      setStep('verify');
      setCooldown(45);
    } catch(err) {
      setError(errorMessage(err));
    } finally {
      setParentVerifying(false);
    }
  };

  const handleParentResend = async () => {
    setError(null);
    setParentNotice(null);
    setParentResending(true);
    try {
      const res = await api<{ message?: string }>('/api/auth/parent/send', {
        method: 'POST',
        body: JSON.stringify({ email: verifyEmail }),
        headers: { 'Content-Type': 'application/json' },
      });
      setParentNotice(res.message ?? 'We sent a new OTP to the parent number.');
      setParentCooldown(45);
    } catch(err) {
      setError(errorMessage(err));
    } finally {
      setParentResending(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) { setError('Enter the 6-digit code from your email.'); return; }
    setVerifying(true);
    try {
      const verified = await endpoints.verifyEmail(verifyEmail, code.trim());
      if ((verified as { parent_verification_required?: boolean }).parent_verification_required) {
        setParentCode('');
        setParentNotice(null);
        setStep('parent');
        setParentCooldown(45);
        return;
      }
      setStep('done');
      setTimeout(() => navigate('/login'), 2500);
    } catch(err) {
      setError(errorMessage(err));
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setNotice(null);
    setResending(true);
    try {
      const res = await endpoints.sendVerificationCode(verifyEmail);
      setNotice(res.message ?? 'We sent a new code to your email.');
      setCooldown(45);
    } catch(err) {
      setError(errorMessage(err));
    } finally {
      setResending(false);
    }
  };

  return (
    <div id="main-content" tabIndex={-1} className="min-h-screen flex items-center justify-center px-5 py-10" style={{ background:'#060D1A', minHeight:'100dvh' }}>
      <motion.div initial={{ opacity:0, y:16 }} animate={{ opacity:1, y:0 }} className="w-full max-w-[520px]">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <h1 className="sr-only">Create your Vefixx account</h1>

        {step === 'done' ? (
          <div className="panel p-8 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background:'rgba(34,197,94,0.12)', border:'1px solid rgba(34,197,94,0.3)' }}>
              <ShieldCheck className="h-7 w-7" style={{ color:'#22C55E' }} />
            </div>
            <h2 className="font-display text-xl font-semibold" style={{ color:'#F0F5FF' }}>Email verified!</h2>
            <p className="mt-2 text-sm" style={{ color:'#8AA3C0' }}>Your 14-day free trial has started. Redirecting to login…</p>
          </div>
        ) : step === 'parent' ? (
          <div className="panel p-6 sm:p-8">
            <div className="mb-6">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background:'rgba(251,191,36,0.12)', border:'1px solid rgba(251,191,36,0.3)' }}>
                <Phone className="h-5 w-5" style={{ color:'#FBBF24' }} />
              </div>
              <h2 className="font-display text-2xl font-semibold" style={{ color:'#F0F5FF' }}>Parent / guardian consent</h2>
              <p className="mt-1 text-sm" style={{ color:'#8AA3C0' }}>
                You entered an age under 18. We sent a 6-digit OTP to the parent/guardian number{' '}
                <span style={{ color:'#F0F5FF', fontWeight:600 }}>{parentPhoneMasked || 'saved for this account'}</span>.
                Ask your parent or guardian for the OTP to continue.
              </p>
            </div>

            <form onSubmit={handleParentVerify} className="space-y-4" noValidate>
              <div>
                <label className="label" htmlFor="parent-code">Parent OTP</label>
                <input
                  id="parent-code"
                  className="field"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456"
                  style={{ letterSpacing: '0.5em', fontSize: '1.25rem', fontWeight: 700, textAlign: 'center', fontFamily: '"JetBrains Mono",monospace' }}
                  value={parentCode}
                  onChange={e => setParentCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px]" style={{ background:'rgba(248,113,113,0.08)', border:'1px solid rgba(248,113,113,0.3)', color:'#FCA5A5' }}>
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" style={{ color:'#F87171' }} />
                  <span>{error}</span>
                </div>
              )}
              {parentNotice && (
                <div role="status" className="rounded-xl px-3.5 py-3 text-[13px]" style={{ background:'rgba(34,197,94,0.08)', border:'1px solid rgba(34,197,94,0.3)', color:'#86EFAC' }}>
                  {parentNotice}
                </div>
              )}

              <button type="submit" className="btn btn-primary h-12 w-full text-[15px]" disabled={parentVerifying || parentCode.length !== 6}>
                {parentVerifying && <Spinner className="h-4 w-4" />}
                {parentVerifying ? 'Verifying…' : 'Verify parent OTP'}
                {!parentVerifying && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <div className="mt-4 flex flex-col items-center gap-2 text-xs" style={{ color: '#8AA3C0' }}>
              <button
                type="button"
                onClick={handleParentResend}
                disabled={parentResending || parentCooldown > 0}
                className="font-semibold disabled:opacity-50"
                style={{ color: '#3B82F6' }}
              >
                {parentResending ? 'Sending…' : parentCooldown > 0 ? `Resend OTP in ${parentCooldown}s` : 'Resend parent OTP'}
              </button>
            </div>
          </div>
        ) : step === 'verify' ? (
          <div className="panel p-8">
            <div className="mb-6">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background:'rgba(59,130,246,0.12)', border:'1px solid rgba(59,130,246,0.3)' }}>
                <Mail className="h-5 w-5" style={{ color:'#3B82F6' }} />
              </div>
              <h2 className="font-display text-2xl font-semibold" style={{ color:'#F0F5FF' }}>Verify your email</h2>
              <p className="mt-1 text-sm" style={{ color:'#8AA3C0' }}>
                We sent a 6-digit code to <span style={{ color:'#F0F5FF', fontWeight:600 }}>{verifyEmail}</span>. Enter it below to activate your account.
              </p>
            </div>

            <form onSubmit={handleVerify} className="space-y-4" noValidate>
              <div>
                <label className="label" htmlFor="verify-code">Verification code</label>
                <input
                  id="verify-code"
                  className="field"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="123456"
                  style={{ letterSpacing: '0.5em', fontSize: '1.25rem', fontWeight: 700, textAlign: 'center', fontFamily: '"JetBrains Mono",monospace' }}
                  value={code}
                  onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px]" style={{ background:'rgba(248,113,113,0.08)', border:'1px solid rgba(248,113,113,0.3)', color:'#FCA5A5' }}>
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" style={{ color:'#F87171' }} />
                  <span>{error}</span>
                </div>
              )}
              {notice && (
                <div role="status" className="rounded-xl px-3.5 py-3 text-[13px]" style={{ background:'rgba(34,197,94,0.08)', border:'1px solid rgba(34,197,94,0.3)', color:'#86EFAC' }}>
                  {notice}
                </div>
              )}

              <button type="submit" className="btn btn-primary h-12 w-full text-[15px]" disabled={verifying || code.length !== 6}>
                {verifying && <Spinner className="h-4 w-4" />}
                {verifying ? 'Verifying…' : 'Verify email'}
                {!verifying && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <div className="mt-4 flex flex-col items-center gap-2 text-xs" style={{ color: '#8AA3C0' }}>
              <button
                type="button"
                onClick={handleResend}
                disabled={resending || cooldown > 0}
                className="font-semibold disabled:opacity-50"
                style={{ color: '#3B82F6' }}
              >
                {resending ? 'Sending…' : cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
              </button>
              <button
                type="button"
                onClick={() => { setStep('form'); setError(null); setNotice(null); }}
                className="underline"
              >
                Change details
              </button>
            </div>
          </div>
        ) : (
          <div className="panel p-8">
            <div className="mb-6">
              <div className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color:'#3B82F6' }}>Create your account</div>
              <h2 className="mt-1 font-display text-2xl font-semibold" style={{ color:'#F0F5FF' }}>Start your free 14-day trial</h2>
              <p className="mt-1 text-sm" style={{ color:'#8AA3C0' }}>No credit card required. Free forever for up to 25 employees.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Company name */}
              <div>
                <label className="label" htmlFor="reg-company">Company Name</label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color:'#8AA3C0' }} />
                  <input id="reg-company" autoComplete="organization" className="field pl-10" placeholder="Bharat Infra Services Pvt Ltd" value={form.company_name} onChange={set('company_name')} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Email */}
                <div>
                  <label className="label" htmlFor="reg-email">Work Email</label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color:'#8AA3C0' }} />
                    <input id="reg-email" autoComplete="email" className="field pl-10" type="email" placeholder="hr@company.in" value={form.email} onChange={set('email')} />
                  </div>
                </div>
                {/* Phone */}
                <div>
                  <label className="label" htmlFor="reg-phone">Phone</label>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color:'#8AA3C0' }} />
                    <input id="reg-phone" autoComplete="tel" type="tel" className="field pl-10" placeholder="+91 98000 00000" value={form.phone} onChange={set('phone')} />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Industry */}
                <div>
                  <label className="label" htmlFor="reg-industry">Industry</label>
                  <select id="reg-industry" className="field" value={form.industry} onChange={set('industry')}>
                    {INDUSTRIES.map(i => <option key={i}>{i}</option>)}
                  </select>
                </div>
                {/* Team size */}
                <div>
                  <label className="label" htmlFor="reg-team">Team Size</label>
                  <div className="relative">
                    <Users className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color:'#8AA3C0' }} />
                    <input id="reg-team" className="field pl-10" type="number" min="1" max="10000" placeholder="25" value={form.employee_count_estimate} onChange={set('employee_count_estimate')} />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {/* Age */}
                <div>
                  <label className="label" htmlFor="signup-age">Your age</label>
                  <input
                    id="signup-age"
                    className="field"
                    type="number"
                    min="1"
                    max="120"
                    placeholder="e.g. 24"
                    value={form.age}
                    onChange={set('age')}
                  />
                </div>
                {/* Parent phone (only when under 18) */}
                {form.age !== '' && Number(form.age) > 0 && Number(form.age) < 18 && (
                  <div>
                    <label className="label" htmlFor="signup-parent-phone">Parent / guardian phone</label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: '#8AA3C0' }} />
                      <input
                        id="signup-parent-phone"
                        className="field pl-10"
                        placeholder="+91 98000 00000"
                        value={form.parent_phone}
                        onChange={set('parent_phone')}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px]" style={{ color:'#FBBF24' }}>
                      Under 18: a 6-digit OTP will be sent to this number for parent consent.
                    </p>
                  </div>
                )}
              </div>

              {/* Password */}
              <div>
                <label className="label" htmlFor="reg-password">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color:'#8AA3C0' }} />
                  <input id="reg-password" autoComplete="new-password" className="field pl-10 pr-12" type={showPwd ? 'text' : 'password'} placeholder="Minimum 8 characters" value={form.password} onChange={set('password')} />
                  <button
                    type="button"
                    onClick={() => setShowPwd(v=>!v)}
                    aria-label={showPwd ? 'Hide password' : 'Show password'}
                    aria-pressed={showPwd}
                    className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center"
                    style={{ color:'#8AA3C0' }}
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div role="alert" className="flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px]" style={{ background:'rgba(248,113,113,0.08)', border:'1px solid rgba(248,113,113,0.3)', color:'#FCA5A5' }}>
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" style={{ color:'#F87171' }} />
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" className="btn btn-primary h-12 w-full text-[15px]" disabled={submitting}>
                {submitting && <Spinner className="h-4 w-4" />}
                {submitting ? 'Creating account…' : 'Create free account'}
                {!submitting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <p className="mt-3 text-center text-[11px] leading-relaxed" style={{ color: '#8AA3C0' }}>
              By creating an account you agree to our{' '}
              <Link to="/terms" className="font-semibold" style={{ color:'#8AA3C0' }}>Terms &amp; Conditions</Link>
              {' '}and{' '}
              <Link to="/privacy" className="font-semibold" style={{ color:'#8AA3C0' }}>Privacy Policy</Link>.
            </p>
            <p className="mt-4 text-center text-xs" style={{ color: '#8AA3C0' }}>
              Already have an account?{' '}
              <Link to="/login" className="font-semibold" style={{ color:'#3B82F6' }}>Sign in</Link>
            </p>
          </div>
        )}

        {/* Plan highlights */}
        <div className="mt-6 grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
          {[
            { label:'Starter', price:'Free', sub:'Up to 25 staff', color:'#22C55E' },
            { label:'Growth', price:'₹15/emp/mo', sub:'Up to 200 staff', color:'#3B82F6' },
            { label:'Pro', price:'₹30/emp/mo', sub:'Unlimited', color:'#8B5CF6' },
          ].map(p => (
            <div key={p.label} className="panel-inset min-w-0 p-3 text-center">
              <div className="text-xs font-bold" style={{ color:p.color }}>{p.label}</div>
              <div className="mt-1 text-sm font-semibold" style={{ color:'#F0F5FF' }}>{p.price}</div>
              <div className="text-[11px]" style={{ color: '#8AA3C0' }}>{p.sub}</div>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
