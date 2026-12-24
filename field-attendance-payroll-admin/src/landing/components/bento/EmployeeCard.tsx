import { useMemo, useState, type MouseEvent } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from 'framer-motion';
import { BadgeCheck, ChevronLeft, ChevronRight, RotateCw, Search } from 'lucide-react';
import Logo from '../Logo';
import { useApp } from '../../context/AppContext';
import { EASE_OUT, formatDateIST } from '../../lib/motion';
import type { Employee } from '../../lib/types';

function CodeMatrix({ code }: { code: string }) {
  const cells = useMemo(() => {
    let h = 0;
    for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) >>> 0;
    const out: boolean[] = [];
    for (let i = 0; i < 49; i++) {
      h = (h * 1664525 + 1013904223) >>> 0;
      const r = Math.floor(i / 7);
      const c = i % 7;
      const corner = (r < 2 && c < 2) || (r < 2 && c > 4) || (r > 4 && c < 2);
      out.push(corner || (h >>> 8) % 100 > 46);
    }
    return out;
  }, [code]);

  return (
    <svg viewBox="0 0 7 7" className="h-14 w-14 shrink-0 rounded-lg bg-white p-1" aria-hidden="true">
      {cells.map((on, i) =>
        on ? <rect key={i} x={i % 7} y={Math.floor(i / 7)} width="1" height="1" fill="#050507" /> : null,
      )}
    </svg>
  );
}

const avatar = (e: Employee) =>
  `linear-gradient(135deg, hsl(${e.avatar_hue} 90% 62%), hsl(${(e.avatar_hue + 70) % 360} 88% 55%))`;

const dot = (status: string) =>
  status === 'On site' ? 'bg-volt' : status === 'On route' ? 'bg-amber-400' : 'bg-white/30';

/** Digital ID card with 3D tilt, flip-to-back and a searchable roster. */
export default function EmployeeCard() {
  const { employees, loading } = useApp();
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [query, setQuery] = useState('');

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const gx = useMotionValue(50);
  const gy = useMotionValue(50);
  const rotateX = useSpring(useTransform(my, [-0.5, 0.5], [9, -9]), { stiffness: 220, damping: 22 });
  const rotateY = useSpring(useTransform(mx, [-0.5, 0.5], [-12, 12]), { stiffness: 220, damping: 22 });
  const sheen = useMotionTemplate`radial-gradient(260px circle at ${gx}% ${gy}%, rgba(255,255,255,0.24), transparent 70%)`;

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    mx.set(px - 0.5);
    my.set(py - 0.5);
    gx.set(px * 100);
    gy.set(py * 100);
  };
  const reset = () => {
    mx.set(0);
    my.set(0);
    gx.set(50);
    gy.set(50);
  };

  const emp = employees[idx];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return employees.filter((e) => `${e.full_name} ${e.role} ${e.site}`.toLowerCase().includes(q));
  }, [employees, query]);

  if (loading && !employees.length) {
    return <div className="h-64 animate-pulse rounded-2xl bg-white/[0.02]" />;
  }
  if (!emp) return null;

  return (
    <div className="grid gap-5 sm:grid-cols-12">
      <div className="flex flex-col items-center sm:col-span-6">
        <div className="relative h-60 w-full max-w-[300px] [perspective:1200px]">
          <motion.div
            onMouseMove={onMove}
            onMouseLeave={reset}
            onClick={() => setFlipped((f) => !f)}
            style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
            className="relative h-full w-full cursor-pointer"
          >
            <motion.div
              animate={{ rotateY: flipped ? 180 : 0 }}
              transition={{ duration: 0.7, ease: EASE_OUT }}
              style={{ transformStyle: 'preserve-3d' }}
              className="relative h-full w-full"
            >
              {/* front */}
              <div
                style={{ backfaceVisibility: 'hidden' }}
                className="absolute inset-0 overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-white/[0.13] via-white/[0.04] to-iris/15 p-4"
              >
                <motion.div style={{ background: sheen }} className="pointer-events-none absolute inset-0" />
                <div className="relative flex h-full flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Logo className="h-5 w-auto" />
                      <span className="font-display text-xs font-bold tracking-tight">VeFixx ID</span>
                    </span>
                    {emp.verified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-volt/15 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] text-volt">
                        <BadgeCheck className="h-3 w-3" /> Verified
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div
                      style={{ background: avatar(emp) }}
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-bold text-obsidian shadow-lg"
                    >
                      {emp.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-display text-lg font-semibold leading-tight">
                        {emp.full_name}
                      </div>
                      <div className="truncate text-xs text-white/60">{emp.role}</div>
                      <div className="mt-1 font-mono text-[10px] text-volt">{emp.employee_code}</div>
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0 space-y-0.5 font-mono text-[10px] text-white/55">
                      <div className="truncate">{emp.site}</div>
                      <div className="truncate">{emp.shift}</div>
                      <div className="flex items-center gap-1.5">
                        <span className={`h-1.5 w-1.5 rounded-full ${dot(emp.status)}`} />
                        {emp.status}
                      </div>
                    </div>
                    <CodeMatrix code={emp.employee_code} />
                  </div>
                </div>
              </div>

              {/* back */}
              <div
                style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
                className="absolute inset-0 overflow-hidden rounded-2xl border border-volt/30 bg-[#080a11] p-4"
              >
                <div className="flex h-full flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-volt">
                      Access & credentials
                    </span>
                    <span className="font-mono text-[10px] text-white/40">{emp.employee_code}</span>
                  </div>
                  <dl className="space-y-2.5 text-xs">
                    <div>
                      <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/40">Zones</dt>
                      <dd className="text-white/80">{emp.access_zones}</dd>
                    </div>
                    <div>
                      <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/40">
                        Certifications
                      </dt>
                      <dd className="text-white/80">{emp.certifications}</dd>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/40">
                          Emergency
                        </dt>
                        <dd className="truncate text-white/80">{emp.emergency_contact}</dd>
                      </div>
                      <div>
                        <dt className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/40">Joined</dt>
                        <dd className="text-white/80">{formatDateIST(emp.joined)}</dd>
                      </div>
                    </div>
                  </dl>
                  <div className="font-mono text-[10px] text-white/35">Tap the card to flip</div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="mt-3 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-white/45 transition-colors hover:text-white"
        >
          <RotateCw className="h-3 w-3 text-volt" />
          {flipped ? 'Show front' : 'Flip for credentials'}
        </button>
      </div>

      <div className="flex min-h-0 flex-col sm:col-span-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/35" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people, roles, sites"
            aria-label="Search employees"
            className="w-full rounded-xl border border-white/10 bg-[#0b0c12] py-2 pl-8 pr-3 text-xs text-white outline-none placeholder:text-white/30 focus:border-volt/60"
          />
        </div>

        <ul className="no-scrollbar mt-2 max-h-[208px] space-y-1 overflow-y-auto pr-1">
          {filtered.map((e) => {
            const i = employees.indexOf(e);
            const sel = i === idx;
            return (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => {
                    setIdx(i);
                    setFlipped(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                    sel ? 'bg-volt/10 ring-1 ring-volt/40' : 'hover:bg-white/5'
                  }`}
                >
                  <span
                    style={{ background: avatar(e) }}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-display text-[11px] font-bold text-obsidian"
                  >
                    {e.initials}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-white/90">{e.full_name}</span>
                    <span className="block truncate font-mono text-[10px] text-white/40">
                      {e.role} · {e.site}
                    </span>
                  </span>
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot(e.status)}`} />
                </button>
              </li>
            );
          })}
          {!filtered.length && (
            <li className="px-2 py-4 text-center text-xs text-white/40">No matching people</li>
          )}
        </ul>

        <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-white/40">
          <span>
            {idx + 1} of {employees.length} records
          </span>
          <span className="flex gap-1">
            <button
              type="button"
              aria-label="Previous employee"
              onClick={() => {
                setIdx((i) => (i - 1 + employees.length) % employees.length);
                setFlipped(false);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/60 hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Next employee"
              onClick={() => {
                setIdx((i) => (i + 1) % employees.length);
                setFlipped(false);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-white/60 hover:text-white"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}