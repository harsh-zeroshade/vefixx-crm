import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, LoaderCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatDateIST, formatMoney } from '../../lib/motion';
import { AnimatedNumber } from '../CountUp';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-white/55">{label}</span>
      <span className="font-mono text-white/80">{value}</span>
    </div>
  );
}

/** Automated salary calculation with a one-click payout ticker. */
export default function PayrollCard() {
  const { payroll, loading, refreshPayroll } = useApp();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hours, setHours] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected =
    payroll.find((p) => p.id === selectedId) ?? payroll.find((p) => p.status !== 'paid') ?? payroll[0];
  const rate = selected ? selected.overtime / Math.max(1, selected.overtime_hours) : 0;
  const otHours = hours ?? selected?.overtime_hours ?? 0;
  const overtime = Math.round(otHours * rate);
  const net = selected ? selected.base + overtime + selected.allowance - selected.deductions : 0;

  useEffect(() => {
    setHours(null);
    setError(null);
  }, [selected?.id]);

  const paidCount = payroll.filter((p) => p.status === 'paid').length;
  const pendingCount = payroll.length - paidCount;
  const totalNet = useMemo(() => payroll.reduce((a, p) => a + p.net, 0), [payroll]);
  const paidTotal = useMemo(
    () => payroll.filter((p) => p.status === 'paid').reduce((a, p) => a + p.net, 0),
    [payroll],
  );
  const queuedTotal = totalNet - paidTotal;

  const release = async () => {
    // Interactive payout is demo-only on the landing page
    setBusy(true);
    await new Promise(r => setTimeout(r, 800));
    setBusy(false);
  };

  if (loading && !payroll.length) {
    return <div className="h-80 animate-pulse rounded-2xl bg-white/[0.02]" />;
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/40">Payout ticker</span>
        <span className="font-mono text-[10px] text-white/45">
          {paidCount} paid · {pendingCount} queued · {formatMoney(totalNet)}
        </span>
      </div>

      <div className="relative mt-2 overflow-hidden">
        <div className="marquee py-1">
          {[...payroll, ...payroll].map((p, i) => (
            <button
              key={`${p.id}-${i}`}
              type="button"
              onClick={() => setSelectedId(p.id)}
              className={`mx-1 inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                selected?.id === p.id
                  ? 'border-volt/60 bg-volt/10'
                  : 'border-white/8 bg-white/[0.03] hover:border-white/20'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  p.status === 'paid' ? 'bg-volt' : 'animate-pulse bg-amber-400'
                }`}
              />
              <span className="text-white/85">{p.employee_name}</span>
              <span className="font-mono text-white/50">{formatMoney(p.net)}</span>
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-white/35">
                {p.status === 'paid' ? 'paid' : 'queued'}
              </span>
            </button>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[#0a0b11] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#0a0b11] to-transparent" />
      </div>

      {selected && (
        <div className="mt-4 rounded-2xl border border-white/8 bg-white/[0.02] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{selected.employee_name}</div>
              <div className="truncate font-mono text-[11px] text-white/45">
                {selected.role} · {selected.site}
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] ${
                selected.status === 'paid' ? 'bg-volt/10 text-volt' : 'bg-amber-400/10 text-amber-300'
              }`}
            >
              {selected.status === 'paid' ? 'Paid' : 'Queued'}
            </span>
          </div>

          <div className="mt-4 space-y-2 text-xs">
            <Row label="Base pay" value={formatMoney(selected.base)} />
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <label htmlFor="ot-range" className="min-w-0 text-white/55">
                Overtime{' '}
                <span className="font-mono text-white/35">
                  · {otHours}h × {formatMoney(rate)}/h
                </span>
              </label>
              <span className="font-mono text-white/80">{formatMoney(overtime)}</span>
            </div>
            <input
              id="ot-range"
              type="range"
              min={0}
              max={40}
              step={1}
              value={otHours}
              disabled={selected.status === 'paid'}
              onChange={(e) => setHours(Number(e.target.value))}
              className="h-1.5 w-full cursor-pointer accent-[#22e6ff] disabled:cursor-not-allowed disabled:opacity-40"
            />
            <Row label="Allowances" value={`+${formatMoney(selected.allowance)}`} />
            <Row label="Deductions" value={`−${formatMoney(selected.deductions)}`} />
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-3 border-t border-white/8 pt-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-white/40">Net pay</div>
              <div className="font-display text-3xl font-bold tracking-tight">
                <AnimatedNumber value={net} prefix="₹" />
              </div>
            </div>
            <button
              type="button"
              onClick={release}
              disabled={busy || selected.status === 'paid'}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold transition-all ${
                selected.status === 'paid'
                  ? 'cursor-default border border-volt/30 bg-volt/10 text-volt'
                  : 'btn-volt disabled:opacity-50'
              }`}
            >
              {selected.status === 'paid' ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Paid {selected.paid_at ? formatDateIST(selected.paid_at) : ''}
                </>
              ) : busy ? (
                <>
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                  Releasing
                </>
              ) : (
                <>
                  Release payout
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
          {error && <p className="mt-3 text-xs text-rose-400">{error}</p>}
        </div>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          { label: 'Cycle total', value: formatMoney(totalNet) },
          { label: 'Released', value: formatMoney(paidTotal) },
          { label: 'Queued', value: formatMoney(queuedTotal) },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-white/8 bg-white/[0.02] px-3 py-2.5">
            <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/40">{s.label}</div>
            <div className="mt-1 font-display text-sm font-semibold text-white/90">{s.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}