import { useState } from 'react';
import { motion } from 'framer-motion';
import { TriangleAlert } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EASE_OUT } from '../../lib/motion';

export default function SiteCoverageCard() {
  const { sites, loading } = useApp();
  const [sort, setSort] = useState<'gap' | 'top'>('gap');

  const totalIn = sites.reduce((a, s) => a + s.checked_in, 0);
  const totalReq = sites.reduce((a, s) => a + s.required, 0);
  const coverage = totalReq ? (totalIn / totalReq) * 100 : 0;
  const ratio = (s: (typeof sites)[number]) => s.checked_in / s.required;
  const gaps = sites.filter((s) => ratio(s) < 0.95);
  const watch = sites.filter((s) => ratio(s) >= 0.95 && ratio(s) < 0.98).length;
  const rows = [...sites]
    .sort((a, b) => (sort === 'gap' ? ratio(a) - ratio(b) : ratio(b) - ratio(a)))
    .slice(0, 4);
  const C = 2 * Math.PI * 42;

  if (loading && !sites.length) {
    return <div className="h-64 animate-pulse rounded-2xl bg-white/[0.02]" />;
  }

  return (
    <div>
      <div className="flex flex-col items-center gap-4 min-[420px]:flex-row min-[420px]:items-center sm:gap-5">
        <div className="relative h-24 w-24 shrink-0 sm:h-28 sm:w-28">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <defs>
              <linearGradient id="covGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#22e6ff" />
                <stop offset="100%" stopColor="#8b5cff" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="9" />
            <motion.circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke="url(#covGrad)"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={C}
              initial={{ strokeDashoffset: C }}
              animate={{ strokeDashoffset: C * (1 - coverage / 100) }}
              transition={{ duration: 1.3, ease: EASE_OUT }}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-2xl font-bold">{coverage.toFixed(1)}%</span>
            <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-white/40">covered</span>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-white/55">Sites online</span>
            <span className="font-mono text-white">
              {sites.length}/{sites.length}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/55">On watch</span>
            <span className="font-mono text-white">{watch}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/55">Coverage gaps</span>
            <span className={`font-mono ${gaps.length ? 'text-iris' : 'text-white'}`}>{gaps.length}</span>
          </div>
          {gaps.length > 0 && (
            <div className="flex items-center gap-1.5 rounded-lg border border-iris/30 bg-iris/10 px-2 py-1 text-[11px] text-iris">
              <TriangleAlert className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {gaps[0].code} needs {gaps[0].required - gaps[0].checked_in} more
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/40">By site</span>
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-0.5">
          {(['gap', 'top'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setSort(k)}
              className={`rounded-full px-2.5 py-0.5 text-[11px] transition-colors ${
                sort === k ? 'bg-white/12 text-white' : 'text-white/45 hover:text-white'
              }`}
            >
              {k === 'gap' ? 'Lowest' : 'Highest'}
            </button>
          ))}
        </div>
      </div>

      <ul className="mt-3 space-y-2.5">
        {rows.map((s) => {
          const p = ratio(s) * 100;
          const gap = p < 95;
          return (
            <li key={s.id}>
              <div className="flex items-center justify-between text-xs">
                <span className="truncate text-white/75">{s.name}</span>
                <span className={`font-mono ${gap ? 'text-iris' : 'text-white/60'}`}>{p.toFixed(1)}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/8">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${p}%` }}
                  transition={{ duration: 0.9, ease: EASE_OUT }}
                  className={`h-full rounded-full ${gap ? 'bg-iris' : 'bg-gradient-to-r from-volt to-[#7fb4ff]'}`}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}