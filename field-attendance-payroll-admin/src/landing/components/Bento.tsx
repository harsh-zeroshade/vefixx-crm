import { Component, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import SectionHeader from './SectionHeader';
import GlassCard from './GlassCard';
import { useStaggerReveal } from './useStaggerReveal';
import { useApp } from '../context/AppContext';
import { FALLBACK_ICON, MODULE_ICONS } from '../lib/icons';
import { EASE_OUT } from '../lib/motion';
import type { Module } from '../lib/types';
import AttendanceMap from './bento/AttendanceMap';
import PayrollCard from './bento/PayrollCard';
import SiteCoverageCard from './bento/SiteCoverageCard';
import WorkLogsCard from './bento/WorkLogsCard';
import ProjectsCard from './bento/ProjectsCard';
import EmployeeCard from './bento/EmployeeCard';
import EventsCard from './bento/EventsCard';

/* ── Error boundary — prevents one broken card from crashing the page ── */
class CardBoundary extends Component<{ children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() { return { err: true }; }
  render() {
    if (this.state.err) {
      return (
        <div className="flex h-40 items-center justify-center rounded-2xl border border-white/8 bg-white/[0.02] text-sm text-white/30">
          Preview loading…
        </div>
      );
    }
    return this.props.children;
  }
}

interface CardProps {
  module: Module | undefined;
  span: string;
  preview: ReactNode;
  dim: boolean;
  focused: boolean;
}

function BentoCard({ module, span, preview, dim, focused }: CardProps) {
  if (!module) {
    return (
      <div data-reveal className={span}>
        <div className="h-[420px] animate-pulse rounded-3xl border border-white/6 bg-white/[0.02]" />
      </div>
    );
  }

  const Icon = MODULE_ICONS[module.slug] ?? FALLBACK_ICON;
  const cyan = module.accent === 'cyan';

  return (
    <div data-reveal className={span}>
      <GlassCard
        glow={cyan ? 'volt' : 'iris'}
        className={`h-full transition-opacity duration-500 ${dim ? 'opacity-30' : 'opacity-100'}`}
      >
        <div className="flex h-full flex-col p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                  cyan ? 'border-volt/30 bg-volt/10 text-volt' : 'border-iris/30 bg-iris/12 text-iris'
                }`}
              >
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-display text-lg font-semibold leading-tight">{module.name}</h3>
                <p className="mt-0.5 text-xs text-white/50">{module.tagline}</p>
              </div>
            </div>
            <span className="hidden shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-white/60 sm:inline-block">
              {module.badge}
            </span>
          </div>

          <AnimatePresence initial={false}>
            {focused && (
              <motion.p
                key="desc"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.35, ease: EASE_OUT }}
                className="overflow-hidden text-sm leading-relaxed text-white/60"
              >
                <span className="block pt-3">{module.description}</span>
              </motion.p>
            )}
          </AnimatePresence>

          <div className="mt-5">{preview}</div>

          <div className="mt-auto flex items-center justify-between border-t border-white/8 pt-4">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/40">
              {module.metric_label}
            </span>
            <span className={`font-display text-sm font-semibold ${cyan ? 'text-volt' : 'text-iris'}`}>
              {module.metric_value}
            </span>
          </div>
        </div>
      </GlassCard>
    </div>
  );
}

export default function Bento() {
  const { landing, activeModule, setActiveModule } = useApp();
  const modules = landing?.modules ?? [];
  const gridRef = useStaggerReveal<HTMLDivElement>(modules.length > 0);
  const get = (slug: string) => modules.find((m) => m.slug === slug);
  const dim = (slug: string) => activeModule !== 'all' && activeModule !== slug;
  const focus = (slug: string) => activeModule === slug;

  const tabs = [{ slug: 'all', name: 'All modules' }, ...modules];

  return (
    <section id="modules" className="relative scroll-mt-20 py-[clamp(4rem,2.6rem+5.5vw,7rem)]">
      <div className="pointer-events-none absolute inset-0 grid-lines [mask-image:radial-gradient(ellipse_70%_60%_at_50%_40%,black,transparent)]" />
      <div className="relative mx-auto max-w-7xl px-5">
        <SectionHeader
          kicker="Platform"
          title="Seven modules. One nervous system."
          highlight={['One']}
          description="Every module reads from the same record of who is where, doing what, and for how long. Each preview below is interactive — tap around."
        />

        <div className="no-scrollbar mt-9 flex items-center gap-2 overflow-x-auto pb-2" role="tablist" aria-label="Modules">
          {tabs.map((t) => {
            const active = activeModule === t.slug;
            return (
              <button
                key={t.slug}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveModule(t.slug)}
                className={`relative inline-flex min-h-11 shrink-0 items-center rounded-full px-4 py-2 text-sm transition-colors ${
                  active ? 'text-obsidian' : 'text-white/60 hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="moduleTab"
                    transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-volt via-[#7fb4ff] to-iris"
                  />
                )}
                <span className="relative font-medium">{t.name}</span>
              </button>
            );
          })}
        </div>

        <div ref={gridRef} className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <BentoCard
            module={get('attendance')}
            span="lg:col-span-7"
            dim={dim('attendance')}
            focused={focus('attendance')}
            preview={<CardBoundary><AttendanceMap /></CardBoundary>}
          />
          <BentoCard
            module={get('payroll')}
            span="lg:col-span-5"
            dim={dim('payroll')}
            focused={focus('payroll')}
            preview={<CardBoundary><PayrollCard /></CardBoundary>}
          />
          <BentoCard
            module={get('sites') ?? get('coverage')}
            span="lg:col-span-4"
            dim={dim('sites')}
            focused={focus('sites')}
            preview={<CardBoundary><SiteCoverageCard /></CardBoundary>}
          />
          <BentoCard
            module={get('leave') ?? get('worklogs')}
            span="lg:col-span-4"
            dim={dim('leave')}
            focused={focus('leave')}
            preview={<CardBoundary><WorkLogsCard /></CardBoundary>}
          />
          <BentoCard
            module={get('tracking') ?? get('projects')}
            span="lg:col-span-4"
            dim={dim('tracking')}
            focused={focus('tracking')}
            preview={<CardBoundary><ProjectsCard /></CardBoundary>}
          />
          <BentoCard
            module={get('employees')}
            span="lg:col-span-7"
            dim={dim('employees')}
            focused={focus('employees')}
            preview={<CardBoundary><EmployeeCard /></CardBoundary>}
          />
          <BentoCard
            module={get('alerts') ?? get('events')}
            span="lg:col-span-5"
            dim={dim('alerts')}
            focused={focus('alerts')}
            preview={<CardBoundary><EventsCard /></CardBoundary>}
          />
        </div>
      </div>
    </section>
  );
}