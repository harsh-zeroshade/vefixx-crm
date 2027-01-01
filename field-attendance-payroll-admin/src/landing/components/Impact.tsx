import CountUp from './CountUp';
import { useStaggerReveal } from './useStaggerReveal';
import { useApp } from '../context/AppContext';

export default function Impact() {
  const { landing } = useApp();
  const stats = (landing?.stats ?? []).filter((s) => s.kind === 'impact');
  const ref = useStaggerReveal<HTMLDivElement>(stats.length > 0);

  return (
    <section id="impact" className="relative scroll-mt-20 py-[clamp(4rem,2.2rem+5vw,6rem)]">
      <div className="mx-auto max-w-7xl px-5">
        <div ref={ref} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.id} data-reveal className="glass rounded-3xl p-6">
              <div className="font-display text-3xl font-bold tracking-tight text-gradient sm:text-5xl">
                <CountUp value={s.value} />
              </div>
              <div className="mt-3 text-sm text-white/75">{s.label}</div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white/55">
                {s.delta}
              </div>
            </div>
          ))}
          {!stats.length &&
            Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-36 animate-pulse rounded-3xl bg-white/[0.02]" />
            ))}
        </div>
      </div>
    </section>
  );
}