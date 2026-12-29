import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ChartGantt, Check, CircleCheck, ClipboardCheck, ScanFace, Timer, Wallet } from 'lucide-react';
import Kinetic from './Kinetic';
import { useApp } from '../context/AppContext';
import { EASE_OUT } from '../lib/motion';
import type { PipelineStep } from '../lib/types';

gsap.registerPlugin(ScrollTrigger);

const STEP_ICONS = [ScanFace, Timer, ClipboardCheck, ChartGantt, Wallet];

function FenceViz() {
  return (
    <svg viewBox="0 0 200 140" className="mx-auto h-36 w-full max-w-[240px]">
      <circle cx="100" cy="70" r="56" fill="rgba(34,230,255,0.06)" />
      <circle
        cx="100"
        cy="70"
        r="56"
        fill="none"
        stroke="#22e6ff"
        strokeWidth="1.2"
        strokeDasharray="5 6"
        className="fence-spin"
        style={{ transformOrigin: '100px 70px' }}
      />
      <circle cx="100" cy="70" r="30" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
      <circle
        cx="100"
        cy="70"
        r="5"
        fill="none"
        stroke="#22e6ff"
        strokeWidth="1.5"
        className="pulse-ring"
        style={{ transformOrigin: '100px 70px' }}
      />
      <circle cx="100" cy="70" r="3.5" fill="#ffffff" />
      <path d="M100 70 L143 43" stroke="rgba(255,255,255,0.35)" strokeWidth="1" strokeDasharray="2 3" />
      <circle cx="143" cy="43" r="4.5" fill="#8b5cff" />
      <circle
        cx="143"
        cy="43"
        r="5"
        fill="none"
        stroke="#8b5cff"
        strokeWidth="1.5"
        className="pulse-ring"
        style={{ transformOrigin: '143px 43px', animationDelay: '0.7s' }}
      />
    </svg>
  );
}

function ShiftViz() {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
      <div className="flex justify-between font-mono text-[10px] text-white/35">
        <span>06:00</span>
        <span>12:00</span>
        <span>18:00</span>
      </div>
      <div className="relative mt-2 h-9 overflow-hidden rounded-xl bg-white/[0.04]">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 1.1, ease: EASE_OUT }}
          className="absolute inset-y-1.5 left-[24.7%] w-[71.2%] origin-left rounded-lg bg-gradient-to-r from-volt/85 to-iris/85"
        />
        <div className="absolute inset-y-1.5 left-[54%] w-[3.5%] rounded bg-[#0a0b11]" />
      </div>
      <div className="mt-3 flex items-center gap-4 font-mono text-[10px] text-white/45">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-volt" /> On shift
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-white/20" /> Break
        </span>
      </div>
    </div>
  );
}

function WorkViz({ pct }: { pct: number }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-white/40">
        <span>Task completion</span>
        <span className="text-white/70">{pct}%</span>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/8">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1.1, ease: EASE_OUT }}
          className="h-full rounded-full bg-gradient-to-r from-volt to-iris"
        />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.15 + i * 0.1, duration: 0.5 }}
            className="h-12 rounded-lg border border-white/8 bg-gradient-to-br from-white/10 to-white/[0.02] p-1.5"
          >
            <span className="block h-1.5 w-6 rounded-full bg-white/20" />
          </motion.div>
        ))}
      </div>
      <div className="mt-2 font-mono text-[10px] text-white/35">Site photos attached to the log</div>
    </div>
  );
}

function MilestoneViz({ pct }: { pct: number }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
      <div className="relative flex items-center justify-between">
        <div className="absolute inset-x-3 top-3 h-px bg-white/12" />
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 1, ease: EASE_OUT }}
          className="absolute left-3 top-3 h-px w-[58%] origin-left bg-gradient-to-r from-volt to-iris"
        />
        {[0, 1, 2, 3].map((i) => {
          const done = i < 3;
          return (
            <div key={i} className="relative flex flex-col items-center gap-2">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                  done ? 'border-volt bg-volt/20 text-volt' : 'border-white/15 bg-[#0a0b11] text-white/30'
                }`}
              >
                {done ? <Check className="h-3 w-3" /> : <span className="h-1.5 w-1.5 rounded-full bg-white/30" />}
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/40">M{i + 1}</span>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-white/40">
        <span>Budget used</span>
        <span className="text-white/70">{pct}%</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/8">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1.1, ease: EASE_OUT }}
          className="h-full rounded-full bg-gradient-to-r from-volt to-iris"
        />
      </div>
    </div>
  );
}

function PayoutViz() {
  const rows = ['Base pay', 'Overtime', 'Allowances', 'Deductions'];
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
      <div className="space-y-2">
        {rows.map((r, i) => (
          <motion.div
            key={r}
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.08 * i, duration: 0.45, ease: EASE_OUT }}
            className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-1.5"
          >
            <span className="text-xs text-white/60">{r}</span>
            <CircleCheck className="h-3.5 w-3.5 text-volt" />
          </motion.div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-volt">
        <span className="h-1.5 w-1.5 rounded-full bg-volt animate-ping" /> Released to bank
      </div>
    </div>
  );
}

function StageVisual({ step, index }: { step: PipelineStep; index: number }) {
  const Icon = STEP_ICONS[index % STEP_ICONS.length];
  const numeric = step.sample_value.match(/[\d.]+/) ?? step.sample_meta.match(/[\d.]+/);
  const pct = Math.min(100, Math.max(8, numeric ? Math.round(parseFloat(numeric[0])) : 60));

  return (
    <div className="grid gap-4 sm:grid-cols-12 sm:items-center sm:gap-6">
      <div className="sm:col-span-6">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-volt/30 bg-volt/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-volt">
          <Icon className="h-3.5 w-3.5" />
          {step.kicker}
        </div>
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">{step.sample_label}</div>
        <div className="mt-2 break-words font-display text-2xl font-bold tracking-tight text-gradient sm:text-4xl">
          {step.sample_value}
        </div>
        <div className="mt-3 flex items-center gap-2 font-mono text-[11px] text-white/45">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-volt animate-pulse" />
          {step.sample_meta}
        </div>
      </div>
      <div className="sm:col-span-6">
        {step.slug === 'check-in' && <FenceViz />}
        {step.slug === 'attendance' && <ShiftViz />}
        {step.slug === 'work-log' && <WorkViz pct={pct} />}
        {step.slug === 'project' && <MilestoneViz pct={pct} />}
        {step.slug === 'payroll' && <PayoutViz />}
      </div>
    </div>
  );
}

function PipelineTrack({
  progress,
  active,
  steps,
}: {
  progress: MotionValue<number>;
  active: number;
  steps: PipelineStep[];
}) {
  const fill = useTransform(progress, [0, 1], ['0%', '100%']);
  const packet = useTransform(progress, [0, 1], ['0%', '100%']);
  const inset = `${50 / Math.max(1, steps.length)}%`;

  return (
    <div className="relative">
      <div className="absolute top-4 h-px bg-white/10" style={{ left: inset, right: inset }} />
      <div className="absolute top-4 h-px" style={{ left: inset, right: inset }}>
        <motion.div
          style={{ width: fill }}
          className="h-[2px] -translate-y-[0.5px] bg-gradient-to-r from-volt to-iris shadow-[0_0_14px_#22e6ff]"
        />
        <motion.div style={{ left: packet }} className="absolute top-0 -translate-x-1/2 -translate-y-1/2">
          <span className="block h-3 w-3 rounded-full bg-white shadow-[0_0_22px_5px_rgba(34,230,255,0.85)]" />
        </motion.div>
      </div>
      <div
        className="relative grid"
        style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
      >
        {steps.map((s, i) => {
          const reached = i <= active;
          return (
            <div key={s.id} className="flex flex-col items-center text-center">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full border font-mono text-xs transition-colors duration-300 ${
                  reached
                    ? 'border-volt bg-volt/15 text-volt shadow-[0_0_22px_rgba(34,230,255,0.5)]'
                    : 'border-white/15 bg-obsidian text-white/35'
                }`}
              >
                {i < active ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span
                className={`mt-2 max-w-full break-words px-0.5 text-center font-mono text-[8px] uppercase leading-[1.25] tracking-[0.06em] transition-colors sm:mt-2.5 sm:max-w-[96px] sm:text-[10px] sm:tracking-[0.14em] ${
                  i === active ? 'text-white' : 'text-white/35'
                }`}
              >
                {s.slug.replace('-', ' ')}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Pinned GSAP ScrollTrigger walkthrough: site check-in → final payroll. */
export default function Walkthrough() {
  const { landing } = useApp();
  const steps = landing?.pipeline ?? [];
  const sectionRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<ScrollTrigger | null>(null);
  const [active, setActive] = useState(0);
  const progress = useMotionValue(0);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || !steps.length) return;

    const mm = gsap.matchMedia();
    mm.add(
      {
        desktop: '(min-width: 1024px) and (prefers-reduced-motion: no-preference)',
        stacked: '(max-width: 1023px), (prefers-reduced-motion: reduce)',
      },
      (ctx) => {
        const desktop = Boolean((ctx.conditions as { desktop?: boolean }).desktop);
        if (desktop) {
          const st = ScrollTrigger.create({
            trigger: section,
            start: 'top top',
            end: '+=320%',
            pin: true,
            scrub: 0.5,
            anticipatePin: 1,
            onUpdate: (self) => progress.set(self.progress),
          });
          triggerRef.current = st;
        } else {
          gsap.utils.toArray<HTMLElement>('[data-step-card]', section).forEach((card) => {
            gsap.fromTo(
              card,
              { opacity: 0, y: 40 },
              {
                opacity: 1,
                y: 0,
                duration: 0.85,
                ease: 'power3.out',
                scrollTrigger: { trigger: card, start: 'top 88%', once: true },
              },
            );
          });
        }
      },
    );

    return () => {
      triggerRef.current = null;
      mm.revert();
    };
  }, [steps.length, progress]);

  useMotionValueEvent(progress, 'change', (v) => {
    if (!steps.length) return;
    const i = Math.min(steps.length - 1, Math.floor(v * steps.length));
    setActive((prev) => (prev === i ? prev : i));
  });

  const goTo = (i: number) => {
    const st = triggerRef.current;
    if (!st || !steps.length) return;
    const target = st.start + ((i + 0.5) / steps.length) * (st.end - st.start);
    window.scrollTo({ top: target, behavior: 'smooth' });
  };

  const current = steps[active];

  return (
    <section id="walkthrough" ref={sectionRef} className="wt-section relative scroll-mt-16">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_70%_50%,rgba(139,92,255,0.07),transparent_70%)]" />
      <div className="relative mx-auto w-full max-w-7xl px-5">
        {/* Desktop: pinned */}
        <div className="wt-desktop gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-3 font-mono text-xs uppercase tracking-[0.24em] text-volt">
              <span className="h-px w-8 bg-gradient-to-r from-transparent to-volt" />
              Workflow
            </div>
            <Kinetic
              as="h2"
              text="From site check-in to final payroll"
              highlight={['payroll']}
              className="mt-4 font-display text-3xl font-bold leading-[1.04] tracking-[-0.035em] xl:text-5xl"
            />
            <p className="mt-3 max-w-md text-sm leading-relaxed text-white/55 xl:text-base">
              Scroll to follow a single shift as it travels through Vefixx — every event verified, every hour
              accounted for.
            </p>

            <ol className="mt-6 space-y-1">
              {steps.map((s, i) => {
                const isActive = i === active;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => goTo(i)}
                      className="relative min-h-11 w-full rounded-2xl px-4 py-3 text-left"
                    >
                      {isActive && (
                        <motion.span
                          layoutId="stepHi"
                          transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                          className="absolute inset-0 rounded-2xl border border-volt/25 bg-white/[0.05]"
                        />
                      )}
                      <span className="relative flex items-center gap-3.5">
                        <span className={`font-mono text-xs ${isActive ? 'text-volt' : 'text-white/30'}`}>
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span
                          className={`font-display text-base font-semibold xl:text-lg ${
                            isActive ? 'text-white' : 'text-white/45'
                          }`}
                        >
                          {s.title}
                        </span>
                        <span className="ml-auto hidden font-mono text-[10px] text-white/35 sm:inline">
                          {s.kicker}
                        </span>
                      </span>
                      {isActive && (
                        <motion.p
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          transition={{ duration: 0.4, ease: EASE_OUT }}
                          className="relative overflow-hidden pl-8 text-sm leading-relaxed text-white/60"
                        >
                          <span className="block pt-1.5">{s.description}</span>
                        </motion.p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>

          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-3xl glass p-6 sm:p-8">
              <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-volt/10 blur-3xl" />
              <PipelineTrack progress={progress} active={active} steps={steps} />
              <div className="mt-8 min-h-[215px]">
                <AnimatePresence mode="wait">
                  {current && (
                    <motion.div
                      key={current.slug}
                      initial={{ opacity: 0, y: 26, filter: 'blur(8px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -18, filter: 'blur(8px)' }}
                      transition={{ duration: 0.45, ease: EASE_OUT }}
                    >
                      <StageVisual step={current} index={active} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className="mt-6 flex items-center justify-between border-t border-white/8 pt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-white/40">
                <span>
                  Step {String(Math.min(active + 1, Math.max(1, steps.length))).padStart(2, '0')} /{' '}
                  {String(steps.length).padStart(2, '0')}
                </span>
                <span>Field data → payroll</span>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile / reduced motion: stacked story */}
        <div className="wt-mobile">
          <div className="inline-flex items-center gap-3 font-mono text-xs uppercase tracking-[0.24em] text-volt">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-volt" />
            Workflow
          </div>
          <Kinetic
            as="h2"
            text="From site check-in to final payroll"
            highlight={['payroll']}
            className="mt-4 font-display text-[clamp(2rem,1.61rem_+_1.74vw,3rem)] font-bold leading-[1.04] tracking-[-0.035em] [overflow-wrap:break-word]"
          />
          <p className="mt-4 text-base leading-relaxed text-white/60">
            Follow a single shift as it travels through Vefixx — every event verified, every hour accounted for.
          </p>

          <div className="mt-10 space-y-5">
            {steps.map((s, i) => (
              <div key={s.id} data-step-card className="relative pl-9 sm:pl-11">
                {i < steps.length - 1 && (
                  <span className="absolute bottom-[-20px] left-[15px] top-8 w-px bg-gradient-to-b from-volt/50 to-white/5" />
                )}
                <span className="absolute left-0 top-1 flex h-8 w-8 items-center justify-center rounded-full border border-volt/40 bg-volt/10 font-mono text-xs text-volt">
                  {i + 1}
                </span>
                <div className="glass overflow-hidden rounded-3xl p-4 sm:p-5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/40">{s.kicker}</div>
                  <h3 className="mt-1 font-display text-xl font-semibold">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">{s.description}</p>
                  <div className="mt-5">
                    <StageVisual step={s} index={i} />
                  </div>
                </div>
              </div>
            ))}
            {!steps.length && <div className="h-64 animate-pulse rounded-3xl bg-white/[0.02]" />}
          </div>
        </div>
      </div>
    </section>
  );
}