import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Activity, ArrowRight, MousePointer2, Play, Radio, Users, Wallet } from 'lucide-react';
import Kinetic from './Kinetic';
import CountUp from './CountUp';
import { useApp } from '../context/AppContext';
import { EASE_OUT } from '../lib/motion';
import { FALLBACK_ICON, MODULE_ICONS } from '../lib/icons';

const ParticleField = lazy(() => import('./ParticleField'));

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

interface BadgeProps {
  icon: ReactNode;
  value: string;
  label: string;
  tone?: 'volt' | 'iris';
  className?: string;
  delay?: number;
}

function StatusBadge({ icon, value, label, tone = 'volt', className = '', delay = 0 }: BadgeProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.9, delay, ease: EASE_OUT }}
      className={`glass-nav rounded-2xl px-4 py-3 shadow-[0_24px_60px_-30px_rgba(0,0,0,1)] ${className}`}
    >
      <motion.div
        animate={{ y: [0, -7, 0] }}
        transition={{ duration: 5.5 + delay, repeat: Infinity, ease: 'easeInOut' }}
        className="flex items-center gap-3"
      >
        <span
          className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
            tone === 'volt' ? 'bg-volt/12 text-volt' : 'bg-iris/15 text-iris'
          }`}
        >
          {icon}
          <span
            className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full animate-ping ${
              tone === 'volt' ? 'bg-volt' : 'bg-iris'
            }`}
          />
        </span>
        <div className="min-w-0">
          <div className="truncate font-display text-base font-semibold leading-tight text-white">{value}</div>
          <div className="truncate font-mono text-[10px] uppercase tracking-[0.16em] text-white/55">{label}</div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function Hero() {
  const { landing, sites, payroll, loading } = useApp();
  const wrapRef = useRef<HTMLElement>(null);
  const progressRef = useRef(0);
  const maskRef = useRef(1);
  const introRef = useRef<HTMLDivElement>(null);
  const netRef = useRef<HTMLDivElement>(null);
  const badgesRef = useRef<HTMLDivElement>(null);
  const cueRef = useRef<HTMLDivElement>(null);
  const [feedIdx, setFeedIdx] = useState(0);
  const [netOn, setNetOn] = useState(false);

  const modules = landing?.modules ?? [];
  const activity = landing?.activity ?? [];
  const totalIn = sites.reduce((a, s) => a + s.checked_in, 0);
  const totalReq = sites.reduce((a, s) => a + s.required, 0);
  const coverage = totalReq ? (totalIn / totalReq) * 100 : 0;
  const pending = payroll.filter((p) => p.status !== 'paid').length;
  const period = payroll[0]?.period ?? 'current cycle';
  const feed = activity.length ? activity[feedIdx % activity.length] : null;

  useEffect(() => {
    if (activity.length < 2) return;
    const id = window.setInterval(() => setFeedIdx((i) => i + 1), 4200);
    return () => window.clearInterval(id);
  }, [activity.length]);

  useEffect(() => {
    let raf = 0;
    const apply = () => {
      const el = wrapRef.current;
      if (!el) return;
      const total = el.offsetHeight - window.innerHeight;
      const p = total > 0 ? Math.min(1, Math.max(0, -el.getBoundingClientRect().top / total)) : 0;
      progressRef.current = p;

      const intro = 1 - smooth(0.3, 0.52, p);
      const lift = smooth(0.26, 0.56, p);
      if (introRef.current) {
        introRef.current.style.opacity = String(intro);
        introRef.current.style.transform = `translate3d(0, ${-lift * 70}px, 0) scale(${1 - lift * 0.05})`;
        introRef.current.style.pointerEvents = intro < 0.15 ? 'none' : '';
      }
      if (badgesRef.current) {
        badgesRef.current.style.opacity = String(intro);
        badgesRef.current.style.transform = `translate3d(0, ${-lift * 110}px, 0)`;
      }
      if (cueRef.current) cueRef.current.style.opacity = String(1 - smooth(0.02, 0.16, p));

      const net = smooth(0.56, 0.8, p);
      if (netRef.current) {
        netRef.current.style.opacity = String(net);
        netRef.current.style.transform = `translate3d(0, ${(1 - net) * 44}px, 0)`;
        netRef.current.style.pointerEvents = net > 0.5 ? '' : 'none';
      }
      maskRef.current = 1 - 0.5 * smooth(0.5, 0.78, p);
      const on = net > 0.5;
      setNetOn((v) => (v === on ? v : on));
    };
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const dash = loading && !sites.length ? '—' : null;

  return (
    <section id="top" ref={wrapRef} className="relative h-[205svh] sm:h-[235svh]">
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_45%,rgba(59,130,246,0.06),transparent_70%)]" />
        <Suspense
          fallback={
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_45%,rgba(59,130,246,0.12),rgba(139,92,246,0.06)_45%,transparent_70%)]" />
          }
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.6, ease: 'easeOut' }}
            className="absolute inset-0"
          >
            <ParticleField progressRef={progressRef} maskRef={maskRef} />
          </motion.div>
        </Suspense>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_58%_40%_at_50%_50%,rgba(6,13,26,0.6),transparent_75%)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-obsidian to-transparent" />

        {/* Phase 1 — headline */}
        <div
          ref={introRef}
          className="relative z-10 mx-auto flex h-full max-w-6xl flex-col items-center justify-center px-4 pb-28 pt-24 text-center sm:px-5 sm:pb-20 sm:pt-20"
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.2, ease: EASE_OUT }}
            className="mb-5 inline-flex items-center gap-2.5 rounded-full glass px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-white/70 sm:text-[11px]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-volt shadow-[0_0_12px_#3B82F6]" />
            Vefixx
          </motion.div>

          <Kinetic
            as="h1"
            immediate
            delay={0.25}
            text="Workforce Intelligence in Motion"
            highlight={['Motion']}
            className="font-display text-[clamp(2.5rem,0.58rem_+_8.52vw,6.4rem)] font-bold leading-[0.94] tracking-[-0.045em] [overflow-wrap:break-word]"
          />

          <motion.p
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.75, ease: EASE_OUT }}
            className="mt-5 max-w-2xl text-sm leading-relaxed text-white/60 sm:mt-6 sm:text-lg"
          >
            Vefixx unites attendance, payroll, work logs, projects, people, geofence sites and alerts
            into one live network — built for Indian field teams, so every hour worked turns into accurate pay in rupees.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 1, delay: 0.9, ease: EASE_OUT }}
            className="mt-7 flex flex-wrap items-center justify-center gap-3 sm:mt-9 sm:gap-4"
          >
            <a
              href="/register"
              className="btn-volt inline-flex min-h-12 items-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold sm:px-7"
            >
              Get Started Free
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#download"
              className="glass inline-flex min-h-12 items-center gap-2 rounded-full px-5 py-3.5 text-sm font-medium text-white/80 transition-colors hover:border-white/20 hover:text-white sm:px-6"
            >
              <Play className="h-3.5 w-3.5 fill-current text-volt" />
              Download mobile app
            </a>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.2, delay: 1.1 }}
            className="mt-6 flex w-full max-w-full flex-wrap justify-center gap-2 px-1 sm:mt-12 sm:gap-2.5"
          >
            {modules.length
              ? modules.map((m) => {
                  const Icon = MODULE_ICONS[m.slug] ?? FALLBACK_ICON;
                  return (
                    <span
                      key={m.id}
                      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/8 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-white/65 sm:gap-2 sm:px-3 sm:text-xs"
                    >
                      <Icon className="h-3.5 w-3.5 text-volt" />
                      {m.name}
                    </span>
                  );
                })
              : Array.from({ length: 7 }).map((_, i) => (
                  <span key={i} className="h-7 w-28 shrink-0 animate-pulse rounded-full bg-white/5" />
                ))}
          </motion.div>
        </div>

        {/* Phase 2 — the network locks in */}
        <div
          ref={netRef}
          style={{ opacity: 0 }}
          className="absolute inset-0 z-10 flex flex-col items-center justify-center px-4 text-center sm:px-5"
        >
          <div className="mb-5 inline-flex items-center gap-2.5 rounded-full glass px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.22em] text-volt">
            <span className="h-1.5 w-1.5 rounded-full bg-volt animate-ping" />
            Network online
          </div>
          <h2 className="max-w-4xl font-display text-[clamp(1.7rem,0.41rem_+_5.74vw,5rem)] font-bold leading-[1.02] tracking-[-0.04em] drop-shadow-[0_4px_40px_rgba(6,13,26,0.95)] sm:leading-[0.98] [overflow-wrap:break-word]">
            Every site. Every shift.
            <br />
            <span className="text-gradient">Every payout.</span> One network.
          </h2>
          <div className="mt-8 grid w-full max-w-lg grid-cols-3 gap-2 sm:mt-12 sm:max-w-none sm:gap-12">
            <div>
              <div className="font-display text-3xl font-bold sm:text-5xl">
                <CountUp value={String(sites.length)} start={netOn} />
              </div>
              <div className="mt-1 font-mono text-[9px] uppercase leading-tight tracking-[0.12em] text-white/55 sm:text-xs sm:tracking-[0.18em]">
                Sites connected
              </div>
            </div>
            <div>
              <div className="font-display text-3xl font-bold text-gradient sm:text-5xl">
                <CountUp value={totalIn.toLocaleString('en-IN')} start={netOn} />
              </div>
              <div className="mt-1 font-mono text-[9px] uppercase leading-tight tracking-[0.12em] text-white/55 sm:text-xs sm:tracking-[0.18em]">
                People on site
              </div>
            </div>
            <div>
              <div className="font-display text-3xl font-bold sm:text-5xl">
                <CountUp value={`${coverage.toFixed(1)}%`} start={netOn} />
              </div>
              <div className="mt-1 font-mono text-[9px] uppercase leading-tight tracking-[0.12em] text-white/55 sm:text-xs sm:tracking-[0.18em]">
                Coverage live
              </div>
            </div>
          </div>
        </div>

        {/* Floating live status badges */}
        <div ref={badgesRef} className="pointer-events-none absolute inset-0 z-10 mx-auto max-w-7xl">
          <div className="hidden lg:block">
            <StatusBadge
              className="absolute left-[3%] top-[20%]"
              delay={1.0}
              icon={<Radio className="h-4 w-4" />}
              value={dash ?? `${coverage.toFixed(1)}%`}
              label="Site coverage active"
            />
            <StatusBadge
              className="absolute right-[3%] top-[23%]"
              delay={1.15}
              tone="iris"
              icon={<Users className="h-4 w-4" />}
              value={dash ?? totalIn.toLocaleString('en-IN')}
              label="Checked in right now"
            />
            <StatusBadge
              className="absolute bottom-[5%] left-[6%]"
              delay={1.3}
              tone="iris"
              icon={<Wallet className="h-4 w-4" />}
              value={dash ?? `${pending} payouts queued`}
              label={`Payroll · ${period}`}
            />
            <StatusBadge
              className="absolute bottom-[6%] right-[5%] max-w-[260px]"
              delay={1.45}
              icon={<Activity className="h-4 w-4" />}
              value={feed ? feed.title : dash ?? 'Listening for field events'}
              label={feed ? `${feed.site} · live` : 'Activity feed'}
            />
          </div>
          <div className="absolute inset-x-0 bottom-14 flex justify-center px-4 sm:bottom-24 lg:hidden">
            <StatusBadge
              delay={1.1}
              icon={<Radio className="h-4 w-4" />}
              value={dash ?? `${coverage.toFixed(1)}% coverage`}
              label={dash ?? `${totalIn.toLocaleString('en-IN')} checked in now`}
            />
          </div>
        </div>

        {/* Scroll cue */}
        <div
          ref={cueRef}
          className="pointer-events-none absolute inset-x-0 bottom-5 z-10 flex flex-col items-center gap-2 text-center"
        >
          <div className="hidden items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-white/55 sm:flex">
            <MousePointer2 className="h-3 w-3 text-volt" />
            Move your cursor or scroll to unite the field
          </div>
          <span className="flex h-7 w-4 items-start justify-center rounded-full border border-white/20 p-1">
            <motion.span
              animate={{ y: [0, 8, 0], opacity: [1, 0.2, 1] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              className="h-1.5 w-1 rounded-full bg-volt"
            />
          </span>
        </div>
      </div>
    </section>
  );
}