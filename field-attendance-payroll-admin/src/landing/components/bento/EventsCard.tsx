import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EASE_OUT, formatTimeIST } from '../../lib/motion';

const dayParts = (d: string) => {
  const dt = new Date(`${d}T12:00:00+05:30`);
  return {
    wd: dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' }),
    day: dt.toLocaleDateString('en-IN', { day: 'numeric', timeZone: 'Asia/Kolkata' }),
  };
};

const chip = (status: string) => {
  if (status === 'Live') return 'bg-volt/15 text-volt';
  if (status.startsWith('Needs') || status.includes('left')) return 'bg-amber-400/12 text-amber-300';
  return 'bg-white/6 text-white/50';
};

/** Upcoming shift / event scheduler with a day strip and expandable rows. */
export default function EventsCard() {
  const { events, loading } = useApp();
  const [tab, setTab] = useState<'shift' | 'event'>('shift');
  const [day, setDay] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  const filtered = useMemo(() => events.filter((e) => e.kind === tab), [events, tab]);
  const days = useMemo(
    () => Array.from(new Set(filtered.map((e) => e.start_time.slice(0, 10)))).sort(),
    [filtered],
  );
  const activeDay = day && days.includes(day) ? day : days[0];
  const items = filtered.filter((e) => e.start_time.slice(0, 10) === activeDay);

  if (loading && !events.length) {
    return <div className="h-72 animate-pulse rounded-2xl bg-white/[0.02]" />;
  }
  if (!events.length) {
    return (
      <div className="flex h-40 items-center justify-center rounded-2xl border border-white/8 bg-white/[0.02] text-sm text-white/30">
        No scheduled events yet
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-1">
          {(['shift', 'event'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setTab(k);
                setDay(null);
                setOpenId(null);
              }}
              className={`relative rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                tab === k ? 'text-obsidian' : 'text-white/55 hover:text-white'
              }`}
            >
              {tab === k && (
                <motion.span
                  layoutId="eventTab"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-volt"
                />
              )}
              <span className="relative">{k === 'shift' ? 'Shifts' : 'Events'}</span>
            </button>
          ))}
        </div>
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/40">
          {filtered.length} scheduled
        </span>
      </div>

      <div className="no-scrollbar mt-3.5 flex gap-2 overflow-x-auto pb-1">
        {days.map((d) => {
          const { wd, day: num } = dayParts(d);
          const active = d === activeDay;
          return (
            <button
              key={d}
              type="button"
              onClick={() => {
                setDay(d);
                setOpenId(null);
              }}
              className={`relative flex w-14 shrink-0 flex-col items-center rounded-2xl border py-2 transition-colors ${
                active ? 'border-volt/50 text-white' : 'border-white/8 text-white/50 hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="dayHi"
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                  className="absolute inset-0 rounded-2xl bg-volt/12"
                />
              )}
              <span className="relative font-mono text-[10px] uppercase tracking-[0.14em]">{wd}</span>
              <span className="relative font-display text-lg font-semibold">{num}</span>
            </button>
          );
        })}
      </div>

      <ul className="mt-3.5 space-y-2">
        <AnimatePresence mode="popLayout">
          {items.map((e) => {
            const open = openId === e.id;
            const fill = Math.min(100, Math.round((e.attendees / e.capacity) * 100));
            return (
              <motion.li
                key={e.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
                className="overflow-hidden rounded-2xl border border-white/8 bg-white/[0.02]"
              >
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : e.id)}
                  aria-expanded={open}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
                >
                  <div className="w-12 shrink-0 font-mono text-xs text-volt">
                    {formatTimeIST(e.start_time)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-white/90">{e.title}</div>
                    <div className="truncate font-mono text-[10px] text-white/40">
                      {e.site} · {formatTimeIST(e.start_time)}–{formatTimeIST(e.end_time)} IST
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.14em] ${chip(
                      e.status,
                    )}`}
                  >
                    {e.status}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 text-white/35 transition-transform ${open ? 'rotate-180' : ''}`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: EASE_OUT }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-white/8 px-3.5 py-3">
                        <div className="flex items-center justify-between font-mono text-[10px] text-white/45">
                          <span>Owner · {e.owner}</span>
                          <span>
                            {e.attendees}/{e.capacity} assigned
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/8">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${fill}%` }}
                            transition={{ duration: 0.8, ease: EASE_OUT }}
                            className="h-full rounded-full bg-gradient-to-r from-volt to-iris"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            );
          })}
        </AnimatePresence>
        {!items.length && (
          <li className="rounded-2xl border border-white/8 px-4 py-6 text-center text-xs text-white/40">
            Nothing scheduled for this day.
          </li>
        )}
      </ul>
    </div>
  );
}