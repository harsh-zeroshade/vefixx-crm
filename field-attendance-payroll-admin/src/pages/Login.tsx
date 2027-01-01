import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, Lock, Mail, Shield, ShieldCheck, Smartphone } from 'lucide-react';
import { Logo } from '../components/Layout';
import { Spinner } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { api, ApiError, endpoints, errorMessage } from '../lib/api';

export default function Login() {
  const { user, login } = useAuth();
  const navigate        = useNavigate();
  const location        = useLocation();
  const from            = (location.state as { from?: string } | null)?.from ?? '/dashboard';

  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd]   = useState(false);
  const [error, setError]       = useState<string | null>(null);
  const [busy, setBusy]         = useState(false);
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null);
  const [verifyKind, setVerifyKind] = useState<'email' | 'parent'>('email');
  const [code, setCode]         = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice]     = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown(c => (c <= 1 ? 0 : c - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown > 0]);

  if (user && user.role === 'ADMIN') return <Navigate to={from} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) { setError('Enter your admin email and password.'); return; }
    setBusy(true);
    try {
      const u = await login(email.trim(), password);
      if (u.role !== 'ADMIN') {
        setError('Employee account — use the Vefixx mobile app to punch in.');
        return;
      }
      navigate(from, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'EMAIL_NOT_VERIFIED' || err.code === 'PARENT_VERIFICATION_REQUIRED')) {
        const body = err.body as { email?: string } | null;
        setVerifyKind(err.code === 'PARENT_VERIFICATION_REQUIRED' ? 'parent' : 'email');
        setVerifyEmail(String(body?.email ?? email.trim().toLowerCase()));
        setCode('');
        setNotice(null);
        setCooldown(45);
        return;
      }
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: FormEvent) => {
    e.preventDefault();
    if (!verifyEmail) return;
    setError(null);
    if (!/^\d{6}$/.test(code.trim())) {
      setError(verifyKind === 'parent' ? 'Enter the 6-digit parent OTP.' : 'Enter the 6-digit code from your email.');
      return;
    }
    setVerifying(true);
    try {
      if (verifyKind === 'parent') {
        await api('/api/auth/parent/verify', {
          method: 'POST',
          body: JSON.stringify({ email: verifyEmail, code: code.trim() }),
        });
      } else {
        const verified = await endpoints.verifyEmail(verifyEmail, code.trim());
        if ((verified as { parent_verification_required?: boolean }).parent_verification_required) {
          setVerifyKind('parent');
          setCode('');
          setNotice(null);
          setCooldown(45);
          return;
        }
      }
      const u = await login(verifyEmail, password);
      if (u.role !== 'ADMIN') {
        setVerifyEmail(null);
        setError('Employee account — use the Vefixx mobile app to punch in.');
        return;
      }
      navigate(from, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!verifyEmail) return;
    setError(null);
    setNotice(null);
    setResending(true);
    try {
      const res = verifyKind === 'parent'
        ? await api<{ message?: string }>('/api/auth/parent/send', {
            method: 'POST',
            body: JSON.stringify({ email: verifyEmail }),
          })
        : await endpoints.sendVerificationCode(verifyEmail);
      setNotice(res.message ?? 'We sent a new code.');
      setCooldown(45);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setResending(false);
    }
  };

  return (
    /* Full viewport height; scrolls safely when iPad keyboard shrinks the view */
    <div id="main-content" tabIndex={-1} style={{ display: 'flex', minHeight: '100dvh', background: '#060D1A' }}>

      {/* ── LEFT PANEL — decorative, hidden on small screens ── */}
      <div
        className="hidden lg:flex"
        style={{
          flex: '0 0 52%',
          position: 'relative',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 16,
          overflow: 'hidden',
          height: '100dvh',
          background: 'linear-gradient(135deg, #0A1424 0%, #060D1A 100%)',
          borderRight: '1px solid rgba(255,255,255,0.07)',
          padding: 'clamp(1.25rem, 4vh, 2.75rem) clamp(1.5rem, 4vw, 3.25rem)',
        }}
      >
        {/* Grid noise */}
        <div
          style={{
            position: 'absolute', inset: 0, pointerEvents: 'none', opacity: 0.35,
            backgroundImage: 'linear-gradient(rgba(255,255,255,0.03) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.03) 1px,transparent 1px)',
            backgroundSize: '44px 44px',
          }}
        />

        {/* Radar circle — decorative */}
        <div style={{ position: 'absolute', right: -180, top: '50%', transform: 'translateY(-50%)', width: 640, height: 640, pointerEvents: 'none' }}>
          {[0, 14, 28, 42].map(p => (
            <div key={p} style={{ position: 'absolute', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.045)', inset: `${p}%` }} />
          ))}
          {/* Sweep */}
          <div style={{
            position: 'absolute', inset: 0, borderRadius: '50%',
            background: 'conic-gradient(from 0deg, rgba(59,130,246,0) 0deg, rgba(59,130,246,0.22) 55deg, rgba(59,130,246,0) 90deg)',
            animation: 'radar-spin 7.5s linear infinite',
          }} />
          {/* Blips */}
          {[
            { left: '62%', top: '26%', size: 11, color: '#3B82F6', glow: 'rgba(59,130,246,0.5)' },
            { left: '38%', top: '57%', size: 9,  color: '#22C55E', glow: 'rgba(34,197,94,0.5)'  },
            { left: '54%', top: '70%', size: 7,  color: '#FBBF24', glow: 'rgba(251,191,36,0.45)'},
          ].map((b, i) => (
            <div key={i} style={{
              position: 'absolute', borderRadius: '50%',
              left: b.left, top: b.top,
              width: b.size, height: b.size,
              background: b.color,
              boxShadow: `0 0 18px 5px ${b.glow}`,
            }} />
          ))}
        </div>

        {/* Logo */}
        <div style={{ position: 'relative', zIndex: 2 }}>
          <Logo />
        </div>

        {/* Centre content */}
        <div style={{ position: 'relative', zIndex: 2, maxWidth: 480 }}>
          {/* Badge */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            borderRadius: 999, padding: '5px 14px',
            background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.25)',
            fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.16em', textTransform: 'uppercase',
            color: '#3B82F6', marginBottom: 20,
          }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22C55E', animation: 'soft-blink 1.6s ease-in-out infinite' }} />
            Field Attendance Control Room
          </div>

          {/* Headline — fixed size so it never wraps to huge */}
          <p aria-hidden="true" style={{
            fontFamily: '"Space Grotesk",ui-sans-serif,sans-serif',
            fontSize: 'clamp(1.75rem, 1.41rem + 1.09vw, 2.625rem)',
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: '-0.03em',
            color: '#F0F5FF',
            margin: 0,
          }}>
            Every shift verified.<br />
            <span style={{ color: '#3B82F6' }}>Every rupee accounted for.</span>
          </p>

          <p style={{ marginTop: 16, fontSize: '0.875rem', lineHeight: 1.7, color: '#8AA3C0', maxWidth: 400 }}>
            Vefixx turns field attendance into hard evidence — geofenced selfie punch-ins, live GPS tracking and payroll that calculates itself.
          </p>

          {/* Feature bullets */}
          <div className="login-features" style={{ marginTop: 28, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[
              { color: '#3B82F6', title: 'Geofenced selfie punch-in', text: 'Haversine GPS · 40 m ceiling · mock-location rejection' },
              { color: '#22C55E', title: 'Live field tracking',        text: 'Real-time positions · battery · daily route replay' },
              { color: '#FBBF24', title: 'Automated payroll (₹)',       text: 'Net hours × rate · PF/ESI deductions · payslip PDF' },
            ].map(f => (
              <div key={f.title} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: 8, flexShrink: 0,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: `${f.color}18`, border: `1px solid ${f.color}30`,
                }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: f.color }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#F0F5FF' }}>{f.title}</div>
                  <div style={{ fontSize: '0.75rem', color: '#8AA3C0', marginTop: 2 }}>{f.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer badges */}
        <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: '0.6875rem', color: '#8AA3C0' }}>
          {[
            { icon: <Shield style={{ width: 12, height: 12, color: '#3B82F6' }} />, text: 'JWT · role-based access' },
            { icon: <Smartphone style={{ width: 12, height: 12, color: '#3B82F6' }} />, text: 'Mobile app for field staff' },
          ].map(b => (
            <span key={b.text} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              {b.icon}{b.text}
            </span>
          ))}
        </div>
      </div>

      {/* ── RIGHT PANEL — form, always full height, centered ── */}
      <div style={{
        flex: 1,
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        overflowY: 'auto',
        padding: '32px 24px',
      }}>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          style={{ width: '100%', maxWidth: 400, margin: 'auto' }}
        >
          {/* Mobile logo */}
          <div className="mb-6 lg:hidden">
            <Logo />
          </div>

          {/* Heading */}
          <div style={{ marginBottom: 24 }}>
            <div style={{ fontSize: '0.6875rem', fontWeight: 600, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#3B82F6' }}>
              Admin / HR access
            </div>
            <h1 style={{
              margin: '6px 0 0',
              fontFamily: '"Space Grotesk",ui-sans-serif,sans-serif',
              fontSize: '1.625rem', fontWeight: 700, letterSpacing: '-0.02em',
              color: '#F0F5FF', lineHeight: 1.2,
            }}>
              Sign in to console
            </h1>
            <p style={{ marginTop: 6, fontSize: '0.8125rem', color: '#8AA3C0' }}>
              Manage geofence sites, monitor live staff and run payroll.
            </p>
          </div>

          {verifyEmail ? (
            <form onSubmit={handleVerify} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>
              <div style={{
                display: 'flex', alignItems: 'flex-start', gap: 12,
                borderRadius: 14, padding: '14px 16px',
                background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.25)',
              }}>
                <ShieldCheck style={{ width: 18, height: 18, flexShrink: 0, marginTop: 1, color: '#3B82F6' }} />
                <div style={{ fontSize: '0.8125rem', lineHeight: 1.6, color: '#A8BDD4' }}>
                  <div style={{ fontWeight: 600, color: '#F0F5FF', marginBottom: 2 }}>
                    {verifyKind === 'parent' ? 'Parent / guardian consent' : 'Verify your email'}
                  </div>
                  {verifyKind === 'parent' ? (
                    <>A 6-digit OTP was sent to the parent/guardian number saved for{' '}
                    <span style={{ color: '#F0F5FF', fontWeight: 600 }}>{verifyEmail}</span>. Ask your parent or guardian for it to sign in.</>
                  ) : (
                    <>We sent a 6-digit code to <span style={{ color: '#F0F5FF', fontWeight: 600 }}>{verifyEmail}</span>. Enter it below to sign in.</>
                  )}
                </div>
              </div>

              <div>
                <label className="label" htmlFor="login-code">{verifyKind === 'parent' ? 'Parent OTP' : 'Verification code'}</label>
                <input
                  id="login-code"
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
                <div role="alert" style={{
                  display: 'flex', alignItems: 'flex-start', gap: 10,
                  borderRadius: 12, padding: '10px 14px', fontSize: '0.8125rem',
                  background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', color: '#FCA5A5',
                }}>
                  <AlertCircle style={{ width: 15, height: 15, flexShrink: 0, marginTop: 1, color: '#F87171' }} />
                  <span>{error}</span>
                </div>
              )}
              {notice && (
                <div role="status" style={{ borderRadius: 12, padding: '10px 14px', fontSize: '0.8125rem', background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.3)', color: '#86EFAC' }}>
                  {notice}
                </div>
              )}

              <button type="submit" className="btn btn-primary" style={{ height: 46, fontSize: '0.9375rem', marginTop: 4 }} disabled={verifying || code.length !== 6}>
                {verifying && <Spinner className="h-4 w-4" />}
                {verifying ? 'Verifying…' : 'Verify & sign in'}
                {!verifying && <ArrowRight style={{ width: 16, height: 16 }} />}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: '#8AA3C0' }}>
                <button type="button" onClick={() => { setVerifyEmail(null); setError(null); setNotice(null); }} style={{ background: 'none', border: 'none', color: '#8AA3C0', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5, padding: 0 }}>
                  <ArrowLeft style={{ width: 13, height: 13 }} /> Back to sign in
                </button>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={resending || cooldown > 0}
                  style={{ background: 'none', border: 'none', color: '#3B82F6', cursor: cooldown > 0 ? 'default' : 'pointer', fontWeight: 600, opacity: resending || cooldown > 0 ? 0.5 : 1, padding: 0 }}
                >
                  {resending ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                </button>
              </div>
            </form>
          ) : (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }} noValidate>

            {/* Email */}
            <div>
              <label className="label" htmlFor="login-email">Work email</label>
              <div style={{ position: 'relative' }}>
                <Mail style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', width: 16, height: 16, color: '#8AA3C0', pointerEvents: 'none' }} />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  className="field"
                  style={{ paddingLeft: 42 }}
                  placeholder="admin@vefixx.in"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="label" htmlFor="login-password">Password</label>
              <div style={{ position: 'relative' }}>
                <Lock style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', width: 16, height: 16, color: '#8AA3C0', pointerEvents: 'none' }} />
                <input
                  id="login-password"
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  className="field"
                  style={{ paddingLeft: 42, paddingRight: 48 }}
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  aria-invalid={!!error}
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(v => !v)}
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                  aria-pressed={showPwd}
                  style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#8AA3C0', padding: 10, minWidth: 44, minHeight: 44, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  {showPwd ? <EyeOff style={{ width: 16, height: 16 }} /> : <Eye style={{ width: 16, height: 16 }} />}
                </button>
              </div>
            </div>

            {/* Error */}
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

            {/* Submit */}
            <button
              type="submit"
              className="btn btn-primary"
              style={{ height: 46, fontSize: '0.9375rem', marginTop: 4 }}
              disabled={busy}
            >
              {busy && <Spinner className="h-4 w-4" />}
              {busy ? 'Signing in…' : 'Sign in to console'}
              {!busy && <ArrowRight style={{ width: 16, height: 16 }} />}
            </button>
          </form>
          )}

          {/* Register + footer */}
          <div style={{ marginTop: 20, textAlign: 'center' }}>
            <p style={{ fontSize: '0.75rem', color: '#8AA3C0' }}>
              New to Vefixx?{' '}
              <a href="/register" style={{ color: '#3B82F6', fontWeight: 600 }}>
                Register your company →
              </a>
            </p>
            <p style={{ marginTop: 8, fontSize: '0.6875rem', color: '#8AA3C0' }}>
              Secured with JWT · Role-based access · Geofence-verified attendance
            </p>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
