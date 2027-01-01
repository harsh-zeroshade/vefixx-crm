import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CircleCheck, LoaderCircle, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { EASE_OUT } from '../lib/motion';

const TEAM_SIZES = ['1-10', '11-50', '51-200', '201-500', '500+'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function DemoModal() {
  const { demoOpen, closeDemo, demoTopic, landing } = useApp();
  const modules = landing?.modules ?? [];
  const modulesRef = useRef(modules);
  modulesRef.current = modules;

  const [form, setForm] = useState({ full_name: '', work_email: '', company: '', team_size: '51-200', notes: '' });
  const [picked, setPicked] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success'>('idle');
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!demoOpen) return;
    setStatus('idle');
    setErrors({});
    setServerError(null);
    setPicked(modulesRef.current.some((m) => m.name === demoTopic) ? [demoTopic] : []);
  }, [demoOpen, demoTopic]);

  useEffect(() => {
    if (!demoOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDemo();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [demoOpen, closeDemo]);

  const set = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
  };

  const toggle = (name: string) =>
    setPicked((p) => (p.includes(name) ? p.filter((x) => x !== name) : [...p, name]));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!form.full_name.trim()) next.full_name = 'Please enter your name';
    if (!EMAIL.test(form.work_email.trim())) next.work_email = 'Enter a valid work email';
    if (!form.company.trim()) next.company = 'Company is required';
    setErrors(next);
    if (Object.keys(next).length) return;

    setStatus('submitting');
    setServerError(null);
    const message = [
      'Demo request for Vefixx HRMS.',
      `Team size: ${form.team_size} people`,
      picked.length ? `Modules: ${picked.join(', ')}` : '',
      form.notes.trim() ? `Notes: ${form.notes.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const res = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.full_name.trim(),
          email: form.work_email.trim(),
          company: form.company.trim(),
          category: 'demo',
          message,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setServerError(body.message || 'Could not send your request. Email info@vefixx.com directly.');
        setStatus('idle');
        return;
      }
      setStatus('success');
    } catch {
      setServerError('Network error. Check your connection or email info@vefixx.com directly.');
      setStatus('idle');
    }
  };

  const inputClass = (key: string) =>
    `w-full rounded-2xl border bg-white/[0.04] px-4 py-3 text-sm text-white outline-none transition-colors placeholder:text-white/55 ${
      errors[key] ? 'border-rose-500/60' : 'border-white/12 focus:border-volt/60'
    }`;

  return (
    <AnimatePresence>
      {demoOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeDemo();
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="demo-title"
            initial={{ opacity: 0, y: 26, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="relative max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-3xl glass-nav p-6 sm:p-8"
          >
            <button
              type="button"
              onClick={closeDemo}
              aria-label="Close"
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 transition-colors hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            {status === 'success' ? (
              <div className="py-8 text-center" role="status">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-volt/15 text-volt">
                  <CircleCheck className="h-7 w-7" />
                </div>
                <h3 id="demo-title" className="mt-5 font-display text-2xl font-bold">
                  Demo request received
                </h3>
                <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-white/60">
                  Thanks, {form.full_name.split(' ')[0] || 'there'}. Our team will reach out to{' '}
                  <span className="text-white">{form.work_email}</span> within one business day with a tailored
                  walkthrough.
                </p>
                <button
                  type="button"
                  onClick={closeDemo}
                  className="btn-volt mt-7 rounded-full px-6 py-3 text-sm font-semibold"
                >
                  Back to Vefixx
                </button>
              </div>
            ) : (
              <>
                <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-volt">Request a demo</div>
                <h3 id="demo-title" className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                  See Vefixx on your sites
                </h3>
                <p className="mt-2 text-sm text-white/60">
                  A 30-minute walkthrough with your own shifts, sites and payroll rules.
                </p>

                <form onSubmit={submit} noValidate className="mt-6 space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="demo-name" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
                        Full name *
                      </label>
                      <input
                        id="demo-name"
                        value={form.full_name}
                        onChange={(e) => set('full_name', e.target.value)}
                        placeholder="Arjun Sharma"
                        className={inputClass('full_name')}
                      />
                      {errors.full_name && <p className="mt-1 text-xs text-rose-400">{errors.full_name}</p>}
                    </div>
                    <div>
                      <label htmlFor="demo-email" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
                        Work email *
                      </label>
                      <input
                        id="demo-email"
                        type="email"
                        value={form.work_email}
                        onChange={(e) => set('work_email', e.target.value)}
                        placeholder="arjun@yourcompany.in"
                        className={inputClass('work_email')}
                      />
                      {errors.work_email && <p className="mt-1 text-xs text-rose-400">{errors.work_email}</p>}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="demo-company" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
                        Company *
                      </label>
                      <input
                        id="demo-company"
                        value={form.company}
                        onChange={(e) => set('company', e.target.value)}
                        placeholder="Bharat Infra Services Pvt Ltd"
                        className={inputClass('company')}
                      />
                      {errors.company && <p className="mt-1 text-xs text-rose-400">{errors.company}</p>}
                    </div>
                    <div>
                      <label htmlFor="demo-size" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
                        Field team size
                      </label>
                      <select
                        id="demo-size"
                        value={form.team_size}
                        onChange={(e) => set('team_size', e.target.value)}
                        className="w-full rounded-2xl border border-white/12 bg-[#0A1424] px-4 py-3 text-sm text-white outline-none focus:border-volt/60"
                      >
                        {TEAM_SIZES.map((s) => (
                          <option key={s} value={s}>
                            {s} people
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <span className="mb-2 block font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
                      Modules to focus on
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {modules.map((m) => {
                        const on = picked.includes(m.name);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => toggle(m.name)}
                            className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${
                              on
                                ? 'border-volt/60 bg-volt/12 text-volt'
                                : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white'
                            }`}
                          >
                            {m.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="demo-notes" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-white/50">
                      What would you like to solve?
                    </label>
                    <textarea
                      id="demo-notes"
                      rows={3}
                      value={form.notes}
                      onChange={(e) => set('notes', e.target.value)}
                      placeholder="e.g. 140 technicians across 12 sites in Maharashtra, payroll takes 3 days each cycle."
                      className="w-full resize-none rounded-2xl border border-white/12 bg-white/[0.04] px-4 py-3 text-sm text-white outline-none placeholder:text-white/55 focus:border-volt/60"
                    />
                  </div>

                  {serverError && (
                    <p role="alert" className="text-xs text-rose-400">
                      {serverError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={status === 'submitting'}
                    className="btn-volt flex w-full items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold disabled:opacity-60"
                  >
                    {status === 'submitting' ? (
                      <>
                        <LoaderCircle className="h-4 w-4 animate-spin" />
                        Booking…
                      </>
                    ) : (
                      'Request my demo'
                    )}
                  </button>
                </form>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}