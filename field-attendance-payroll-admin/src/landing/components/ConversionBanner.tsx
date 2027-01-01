import { useState, type FormEvent } from 'react';
import { ArrowRight, CircleCheck } from 'lucide-react';
import HorizonCanvas from './HorizonCanvas';
import Kinetic from './Kinetic';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ConversionBanner() {
  const [email, setEmail]     = useState('');
  const [company, setCompany] = useState('');
  const [status, setStatus]   = useState<'idle' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!EMAIL.test(email.trim())) { setStatus('error'); setMessage('Enter a valid work email.'); return; }
    if (!company.trim())           { setStatus('error'); setMessage('Enter your company name.'); return; }
    // Redirect to register page with pre-filled values
    window.location.href = `/register?email=${encodeURIComponent(email.trim())}&company=${encodeURIComponent(company.trim())}`;
  };

  return (
    <section id="demo" className="relative py-[clamp(4rem,2.6rem+5.5vw,7rem)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[#08111F] px-4 py-16 text-center sm:px-12 sm:py-28">
          <HorizonCanvas />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#08111F] to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[70%] bg-gradient-to-t from-[#08111F] via-[#08111F]/85 to-transparent" />

          <div className="relative z-10 mx-auto max-w-3xl">
            <div className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full glass px-3 py-1.5 font-mono text-[9px] uppercase leading-relaxed tracking-[0.1em] text-volt sm:px-3.5 sm:text-[11px] sm:tracking-[0.22em]">
              <span className="h-1.5 w-1.5 rounded-full bg-volt animate-ping" />
              14-day free trial — no credit card
            </div>

            <Kinetic
              as="h2"
              text="Bring your whole workforce into one live network"
              highlight={['network']}
              className="mt-5 font-display text-[clamp(1.75rem,0.67rem_+_4.78vw,4.5rem)] font-bold leading-[1.05] tracking-[-0.04em] sm:leading-[1.02] [overflow-wrap:break-word]"
            />

            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-white/60 sm:text-lg">
              Geofenced attendance, automated payroll, live GPS tracking and leave management — all in one platform.
            </p>

            {status === 'done' ? (
              <div className="mx-auto mt-9 inline-flex items-center gap-2.5 rounded-full border border-volt/40 bg-volt/10 px-5 py-3 text-sm text-volt">
                <CircleCheck className="h-4 w-4" />
                {message}
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="mx-auto mt-9 flex max-w-2xl flex-col gap-3 sm:flex-row">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Work email"
                  aria-label="Work email"
                  className="min-h-12 min-w-0 flex-1 rounded-full border border-white/12 bg-white/[0.04] px-5 py-3.5 text-sm text-white outline-none placeholder:text-white/55 focus:border-volt/60"
                />
                <input
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="Company name"
                  aria-label="Company name"
                  className="min-h-12 min-w-0 flex-1 rounded-full border border-white/12 bg-white/[0.04] px-5 py-3.5 text-sm text-white outline-none placeholder:text-white/55 focus:border-volt/60 sm:max-w-[12.5rem]"
                />
                <button
                  type="submit"
                  className="btn-volt inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold sm:w-auto"
                >
                  Start free trial <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {status === 'error' && <p role="alert" className="mt-3 text-xs text-rose-400">{message}</p>}

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-white/50">
              <span>Free for up to 25 staff</span>
              <span className="hidden sm:inline">·</span>
              <span>Starter plan forever free</span>
              <span className="hidden sm:inline">·</span>
              <a href="/login" className="inline-flex min-h-11 items-center text-white/70 underline decoration-white/30 underline-offset-4 transition-colors hover:text-white">
                Already have an account? Sign in →
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
