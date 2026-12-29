import SectionHeader from './SectionHeader';
import GlassCard from './GlassCard';
import { useStaggerReveal } from './useStaggerReveal';
import { useApp } from '../context/AppContext';

export default function Customers() {
  const { landing } = useApp();
  const customers = landing?.customers ?? [];
  const ref = useStaggerReveal<HTMLDivElement>(customers.length > 0);

  return (
    <section id="customers" className="relative scroll-mt-20 py-[clamp(4rem,2.6rem+5.5vw,7rem)]">
      <div className="mx-auto max-w-7xl px-5">
        <SectionHeader
          kicker="Customers"
          title="Teams that stopped chasing timesheets"
          highlight={['stopped']}
          description="Operations leaders across construction, utilities and facility management run their field workforce on Vefixx — from Pune to Chennai."
        />

        <div ref={ref} className="mt-12 grid gap-4 lg:grid-cols-3">
          {customers.slice(0, 3).map((c) => (
            <div key={c.id} data-reveal>
              <GlassCard className="h-full">
                <div className="flex h-full flex-col p-6">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display text-sm font-semibold">{c.name}</span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/40">
                      {c.sector}
                    </span>
                  </div>
                  <p className="mt-5 flex-1 text-base leading-relaxed text-white/75">“{c.quote}”</p>
                  <div className="mt-6 flex items-end justify-between gap-3 border-t border-white/8 pt-4">
                    <div>
                      <div className="text-sm font-medium">{c.author}</div>
                      <div className="font-mono text-[11px] text-white/45">{c.role}</div>
                    </div>
                    <span className="shrink-0 font-display text-lg font-bold text-gradient">{c.metric}</span>
                  </div>
                </div>
              </GlassCard>
            </div>
          ))}
          {!customers.length &&
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-64 animate-pulse rounded-3xl bg-white/[0.02]" />
            ))}
        </div>

        {customers.length > 0 && (
          <div className="relative mt-10 overflow-hidden py-4">
            <div className="marquee items-center">
              {[...customers, ...customers].map((c, i) => (
                <span
                  key={`${c.id}-${i}`}
                  className="mx-8 shrink-0 font-display text-xl font-semibold text-white/20 sm:text-2xl"
                >
                  {c.name}
                </span>
              ))}
            </div>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-obsidian to-transparent" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-obsidian to-transparent" />
          </div>
        )}
      </div>
    </section>
  );
}