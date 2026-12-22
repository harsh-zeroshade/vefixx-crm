import { useState } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { EASE_OUT, timeAgo } from '../../lib/motion';
import type { Site } from '../../lib/types';

const W = 400;
const H = 236;
const cx = (s: Site) => s.x * 4;
const cy = (s: Site) => s.y * 2.36;
const radius = (s: Site) => Math.min(34, s.radius * 2.7);
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Live geo-fenced check-in pulse map (Attendance) with a coverage lens (Site Coverage). */
export default function AttendanceMap() {
  const { sites, loading } = useApp();
  const [mode, setMode] = useState<'checkin' | 'coverage'>('checkin');
  const [hovered, setHovered] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);

  const active = sites.find((s) => s.id === (hovered ?? selected)) ?? sites[0];
  const pct = active ? Math.round((active.checked_in / active.required) * 1000) / 10 : 0;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1">
          {(['checkin', 'coverage'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`relative whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                mode === m ? 'text-obsidian' : 'text-white/55 hover:text-white'
              }`}
            >
              {mode === m && (
                <motion.span
                  layoutId="mapMode"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-volt"
                />
              )}
              <span className="relative">{m === 'checkin' ? 'Check-ins' : 'Coverage'}</span>
            </button>
          ))}
        </div>
        <div className="flex min-w-0 items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-white/45 sm:text-[10px] sm:tracking-[0.18em]">
          <span className="h-1.5 w-1.5 rounded-full bg-volt animate-ping" />
          Live · geo-fence verified
        </div>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-white/8 bg-[#07080d]">
        {loading && !sites.length ? (
          <div className="aspect-[400/236] animate-pulse bg-white/[0.02]" />
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="block h-auto w-full"
            role="img"
            aria-label="Live geo-fenced check-in map"
          >
            <defs>
              <pattern id="mapGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
              </pattern>
              <radialGradient id="fenceCyan">
                <stop offset="0%" stopColor="#22e6ff" stopOpacity="0.26" />
                <stop offset="100%" stopColor="#22e6ff" stopOpacity="0.03" />
              </radialGradient>
              <radialGradient id="fenceIris">
                <stop offset="0%" stopColor="#8b5cff" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#8b5cff" stopOpacity="0.04" />
              </radialGradient>
            </defs>

            <rect width={W} height={H} fill="url(#mapGrid)" />
            <g fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1">
              <path d="M -10 66 C 80 38, 150 108, 232 78 S 350 40, 410 68" />
              <path d="M -10 168 C 70 190, 160 140, 240 170 S 340 198, 410 158" />
              <path d="M 118 -10 C 140 80, 100 150, 130 250" />
              <path d="M 292 -10 C 272 90, 312 160, 282 250" />
            </g>

            {sites.map((s) => {
              const x = cx(s);
              const y = cy(s);
              const r = radius(s);
              const cov = s.checked_in / s.required;
              const gap = cov < 0.95;
              const stroke = gap ? '#8b5cff' : '#22e6ff';
              const isActive = active?.id === s.id;
              const blips =
                mode === 'checkin'
                  ? Array.from({ length: Math.min(5, Math.max(2, Math.round(cov * 5))) }, (_, i) => {
                      const a = hash(s.id * 7 + i) * Math.PI * 2;
                      const d = r * Math.sqrt(hash(s.id * 13 + i + 5)) * 0.72;
                      return {
                        x: x + Math.cos(a) * d,
                        y: y + Math.sin(a) * d,
                        delay: hash(s.id * 3 + i * 11) * 3.2,
                      };
                    })
                  : [];

              return (
                <g
                  key={s.id}
                  className="cursor-pointer"
                  onMouseEnter={() => setHovered(s.id)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => setSelected(s.id)}
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill={`url(#${gap ? 'fenceIris' : 'fenceCyan'})`}
                    opacity={mode === 'coverage' ? 0.35 + cov * 0.65 : 1}
                  />
                  <circle
                    cx={x}
                    cy={y}
                    r={r}
                    fill="none"
                    stroke={stroke}
                    strokeOpacity={isActive ? 0.95 : 0.45}
                    strokeWidth={isActive ? 1.6 : 1}
                    strokeDasharray="4 5"
                    className="fence-spin"
                    style={{ transformOrigin: `${x}px ${y}px` }}
                  />
                  {mode === 'coverage' && (
                    <circle
                      cx={x}
                      cy={y}
                      r={r + 4}
                      fill="none"
                      stroke={stroke}
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray={`${cov * 2 * Math.PI * (r + 4)} ${2 * Math.PI * (r + 4)}`}
                      transform={`rotate(-90 ${x} ${y})`}
                    />
                  )}
                  {blips.map((b, i) => (
                    <g key={i}>
                      <circle
                        cx={b.x}
                        cy={b.y}
                        r="1.7"
                        fill="#ffffff"
                        className="blip"
                        style={{ transformOrigin: `${b.x}px ${b.y}px`, animationDelay: `${b.delay}s` }}
                      />
                      <circle
                        cx={b.x}
                        cy={b.y}
                        r="1.7"
                        fill="none"
                        stroke={stroke}
                        strokeWidth="1"
                        className="blip-ring"
                        style={{ transformOrigin: `${b.x}px ${b.y}px`, animationDelay: `${b.delay}s` }}
                      />
                    </g>
                  ))}
                  <circle
                    cx={x}
                    cy={y}
                    r="4"
                    fill="none"
                    stroke={stroke}
                    strokeWidth="1.2"
                    className="pulse-ring"
                    style={{ transformOrigin: `${x}px ${y}px` }}
                  />
                  <circle cx={x} cy={y} r="2.2" fill="#ffffff" />
                  <text
                    x={x}
                    y={y + r + 10}
                    textAnchor="middle"
                    fontSize="6.5"
                    fontFamily="JetBrains Mono, monospace"
                    fill="rgba(255,255,255,0.45)"
                  >
                    {s.code}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>

      {active && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-3.5 py-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="h-2 w-2 shrink-0 rounded-full bg-volt animate-pulse" />
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">
                {active.name}{' '}
                <span className="font-mono text-xs text-white/40">
                  · {active.code} · {active.city}
                </span>
              </div>
              <div className="font-mono text-[11px] text-white/45">Last ping {timeAgo(active.last_ping)}</div>
            </div>
          </div>
          <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-start sm:gap-5">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/40">On site</div>
              <div className="font-display text-sm font-semibold">
                {active.checked_in}
                <span className="text-white/40">/{active.required}</span>
              </div>
            </div>
            <div className="w-28 min-w-0 flex-1 sm:w-28 sm:flex-none">
              <div className="flex justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-white/40">
                <span>Coverage</span>
                <span className="text-white/70">{pct}%</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-volt to-iris"
                  animate={{ width: `${pct}%` }}
                  transition={{ duration: 0.6, ease: EASE_OUT }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}