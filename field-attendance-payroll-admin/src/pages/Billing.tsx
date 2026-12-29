import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Badge, ErrorBanner, PageHeader, Skeleton, Spinner, useToast, type BadgeTone } from '../components/ui';
import { endpoints, errorMessage } from '../lib/api';
import { fmtCurrency, fmtDateUTC } from '../lib/format';
import type { BillingSummary, PaymentOrder, PaymentOrderStatus, SubscriptionPlan } from '../lib/types';

const PLAN_MONTH_OPTIONS = [1, 3, 6, 12];

const ORDER_STATUS: Record<PaymentOrderStatus, { label: string; tone: BadgeTone; hint: string }> = {
  pending: {
    label: 'Payment pending',
    tone: 'amber',
    hint: 'Complete the UPI payment on the YouPI checkout page. This page updates automatically.',
  },
  awaiting_reconciliation: {
    label: 'Awaiting bank confirmation',
    tone: 'cyan',
    hint: 'The gateway saw your UPI payment. The plan activates after the bank statement line is reconciled in YouPI.',
  },
  manual_review: {
    label: 'Needs manual review',
    tone: 'coral',
    hint: 'YouPI flagged this payment for review. Open the YouPI merchant admin to check it.',
  },
  paid: { label: 'Paid', tone: 'lime', hint: 'Payment is confirmed and the plan is active.' },
  failed: { label: 'Failed', tone: 'coral', hint: 'Payment failed. Start a new payment.' },
  expired: { label: 'Expired', tone: 'muted', hint: 'The checkout window expired. Start a new payment.' },
  cancelled: { label: 'Cancelled', tone: 'muted', hint: 'The checkout was cancelled. Start a new payment.' },
};

const FEATURE_LABELS: Record<string, string> = {
  attendance: 'Attendance + geofence checks',
  basic_reports: 'Basic reports',
  mobile_app: 'Employee mobile app',
  payroll: 'Payroll and salary slips',
  gps_tracking: 'Live GPS tracking',
  leave_management: 'Leave management',
  advanced_reports: 'Advanced reports',
  custom_branding: 'Custom branding',
  priority_support: 'Priority support',
  api_access: 'API access',
};

function featureLabel(feature: string): string {
  return FEATURE_LABELS[feature] || feature.replace(/_/g, ' ');
}

function planStatus(company: BillingSummary['company']): { label: string; tone: BadgeTone; date: string | null } {
  const now = Date.now();
  const paidExpiry = company?.plan_expires_at ? new Date(company.plan_expires_at).getTime() : null;
  const trialExpiry = company?.trial_ends_at ? new Date(company.trial_ends_at).getTime() : null;
  if (paidExpiry && paidExpiry > now) return { label: 'Active plan', tone: 'lime', date: company!.plan_expires_at };
  if (trialExpiry && trialExpiry > now) return { label: 'Free trial', tone: 'cyan', date: company!.trial_ends_at };
  return { label: 'Expired', tone: 'coral', date: company?.plan_expires_at || company?.trial_ends_at || null };
}

export default function Billing() {
  const { push } = useToast();
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [months, setMonths] = useState(1);
  const [startingPlan, setStartingPlan] = useState<number | null>(null);
  const [trackedOrder, setTrackedOrder] = useState<PaymentOrder | null>(null);
  const [trackOrderId, setTrackOrderId] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('order');
    } catch {
      return null;
    }
  });
  const pollCount = useRef(0);

  const load = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await endpoints.billingSummary();
      setSummary(res);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

  // Poll the order status while a payment is in progress.
  useEffect(() => {
    if (!trackOrderId) return;
    let cancelled = false;
    pollCount.current = 0;
    const tick = async () => {
      try {
        const { order } = await endpoints.billingOrder(trackOrderId);
        if (cancelled) return;
        setTrackedOrder(order);
        if (order.status === 'paid') {
          push({ tone: 'success', title: 'Payment confirmed', message: 'Your plan is now active.' });
          setTrackOrderId(null);
          void load(true);
          return;
        }
        if (['failed', 'expired', 'cancelled', 'manual_review'].includes(order.status)) {
          setTrackOrderId(null);
          return;
        }
        pollCount.current += 1;
        if (pollCount.current < 90) {
          window.setTimeout(() => void tick(), 4000);
        }
      } catch (err) {
        if (!cancelled) {
          setError(errorMessage(err));
          setTrackOrderId(null);
        }
      }
    };
    void tick();
    return () => {
      cancelled = true;
    };
  }, [trackOrderId, load, push]);

  const planById = useMemo(() => {
    const map = new Map<number, SubscriptionPlan>();
    (summary?.plans || []).forEach((p) => map.set(p.id, p));
    return map;
  }, [summary]);

  const billableEmployees = Math.max(1, summary?.employee_count || 0);

  const startPayment = async (plan: SubscriptionPlan) => {
    if (plan.price_per_employee_per_month <= 0) return;
    setStartingPlan(plan.id);
    try {
      const res = await endpoints.createBillingOrder(plan.id, months);
      if (res.checkout_url) {
        window.location.assign(res.checkout_url);
        return;
      }
      push({ tone: 'error', title: 'Payment not started', message: 'The gateway did not return a checkout link.' });
    } catch (err) {
      push({ tone: 'error', title: 'Payment not started', message: errorMessage(err) });
    } finally {
      setStartingPlan(null);
    }
  };

  if (loading && !summary) {
    return (
      <div>
        <PageHeader eyebrow="Subscription" title="Billing & plan" />
        <div className="grid gap-4 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="panel space-y-3 p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-9 w-32" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const status = planStatus(summary?.company || null);
  const tracking = trackedOrder
    ? ORDER_STATUS[trackedOrder.status]
    : trackOrderId
      ? ORDER_STATUS.pending
      : null;

  return (
    <div>
      <PageHeader
        eyebrow="Subscription"
        title="Billing & plan"
        subtitle="Pay by UPI through YouPI-PG. The plan starts after the payment is reconciled."
        actions={
          <button type="button" className="btn btn-ghost" onClick={() => load()} disabled={refreshing}>
            {refreshing ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
            Refresh
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {(trackOrderId || trackedOrder) && tracking && (
        <div
          className="panel mb-5 flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
          style={{ borderColor: 'rgba(59,130,246,0.35)', background: 'rgba(59,130,246,0.06)' }}
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
              {trackedOrder?.status === 'paid' ? <CheckCircle2 className="h-[18px] w-[18px]" /> : <Clock className="h-[18px] w-[18px]" />}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#F0F5FF]">Order {trackedOrder?.order_id || trackOrderId}</span>
                <Badge tone={tracking.tone}>{tracking.label}</Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#8AA3C0]">{tracking.hint}</p>
              {trackedOrder && (
                <p className="mono mt-1 text-[11px] text-[#546A85]">
                  {fmtCurrency(Number(trackedOrder.amount))} · {trackedOrder.months} month{trackedOrder.months === 1 ? '' : 's'}
                  {trackedOrder.utr ? ` · UTR ${trackedOrder.utr}` : ''}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm self-start sm:self-center"
            onClick={() => {
              setTrackOrderId(null);
              setTrackedOrder(null);
              try {
                window.history.replaceState(null, '', window.location.pathname);
              } catch {
                /* ignore */
              }
              void load(true);
            }}
          >
            Close
          </button>
        </div>
      )}

      {!summary?.gateway_configured && (
        <div className="panel mb-5 flex items-start gap-3 p-4" style={{ borderColor: 'rgba(251,191,36,0.3)', background: 'rgba(251,191,36,0.06)' }}>
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FBBF24]" />
          <div className="text-xs leading-relaxed text-[#C8D8EC]">
            <div className="font-semibold text-[#F0F5FF]">UPI payment is not set up yet.</div>
            Add <span className="mono">YOUPI_API_URL</span>, <span className="mono">YOUPI_MERCHANT_ID</span> and{' '}
            <span className="mono">YOUPI_WEBHOOK_SECRET</span> in the server environment, and set the webhook URL in the YouPI
            merchant admin to <span className="mono">https://vefixx.com/api/billing/youpi-webhook</span>.
          </div>
        </div>
      )}

      {/* Current plan */}
      <div className="panel mb-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8AA3C0]">Current plan</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-semibold text-[#F0F5FF]">{summary?.plan?.name || 'Starter'}</h2>
              <Badge tone={status.tone}>{status.label}</Badge>
            </div>
            <p className="mt-1 text-xs text-[#8AA3C0]">
              {summary?.company?.name || 'Workspace'} · {summary?.employee_count || 0} active employee{summary?.employee_count === 1 ? '' : 's'}
              {status.date && <> · valid till <span className="mono text-[#C8D8EC]">{fmtDateUTC(status.date)}</span></>}
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-xs text-[#8AA3C0]">
            <CreditCard className="h-4 w-4 text-[#3B82F6]" />
            Price is per active employee, per month. Minimum 1 employee.
          </div>
        </div>
      </div>

      {/* Plans */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Choose a plan</h2>
          <p className="mt-0.5 text-xs text-[#8AA3C0]">Pay by UPI. No gateway fee on top of the plan price.</p>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-1">
          {PLAN_MONTH_OPTIONS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMonths(m)}
              className="min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors"
              style={{
                background: months === m ? 'rgba(59,130,246,0.16)' : 'transparent',
                color: months === m ? '#F0F5FF' : '#8AA3C0',
              }}
            >
              {m} mo
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(summary?.plans || []).map((plan) => {
          const isCurrent = summary?.plan?.id === plan.id;
          const isFree = plan.price_per_employee_per_month <= 0;
          const total = plan.price_per_employee_per_month * billableEmployees * months;
          return (
            <div
              key={plan.id}
              className="panel relative flex flex-col overflow-hidden p-5"
              style={{ borderColor: isCurrent ? 'rgba(59,130,246,0.45)' : undefined }}
            >
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-[#3B82F6]/80 via-transparent to-transparent" />
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold text-[#F0F5FF]">{plan.name}</h3>
                {isCurrent && <Badge tone="blue">Current</Badge>}
              </div>
              <div className="mt-3 flex items-end gap-1">
                <span className="font-display text-[30px] font-semibold leading-none text-[#F0F5FF]">
                  {isFree ? 'Free' : `₹${plan.price_per_employee_per_month}`}
                </span>
                {!isFree && <span className="pb-0.5 text-xs text-[#8AA3C0]">/ employee / month</span>}
              </div>
              <p className="mt-2 text-xs text-[#8AA3C0]">Up to {plan.max_employees.toLocaleString('en-IN')} employees</p>

              <ul className="mt-4 flex-1 space-y-2 text-sm text-[#A8BDD4]">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#22C55E]" />
                    <span>{featureLabel(f)}</span>
                  </li>
                ))}
              </ul>

              {isFree ? (
                <div className="mt-5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-center text-xs text-[#8AA3C0]">
                  Included for every new company. No payment needed.
                </div>
              ) : (
                <>
                  <div className="mt-5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-xs text-[#A8BDD4]">
                    {billableEmployees} employee{billableEmployees === 1 ? '' : 's'} × {months} month{months === 1 ? '' : 's'} ={' '}
                    <span className="mono font-semibold text-[#F0F5FF]">{fmtCurrency(total)}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary mt-3 w-full"
                    disabled={startingPlan !== null || !summary?.gateway_configured}
                    onClick={() => void startPayment(plan)}
                  >
                    {startingPlan === plan.id ? <Spinner /> : <ExternalLink className="h-4 w-4" />}
                    Pay {fmtCurrency(total)} with UPI
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Payment history */}
      <div className="panel mt-5 overflow-hidden">
        <div className="px-5 pb-3 pt-5">
          <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Payment history</h2>
          <p className="mt-0.5 text-xs text-[#8AA3C0]">A payment is paid only after the bank statement is reconciled in YouPI.</p>
        </div>
        {(summary?.orders || []).length === 0 ? (
          <div className="border-t border-white/[0.06] px-5 py-8 text-center text-sm text-[#8AA3C0]">No payments yet.</div>
        ) : (
          <div className="overflow-x-auto scroll-thin border-t border-white/[0.06]">
            <table className="table-base min-w-[680px]">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Plan</th>
                  <th>Amount</th>
                  <th>Period</th>
                  <th>Status</th>
                  <th>UTR</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {(summary?.orders || []).map((o) => {
                  const meta = ORDER_STATUS[o.status] || ORDER_STATUS.pending;
                  return (
                    <tr key={o.order_id}>
                      <td className="mono text-[11px] text-[#C8D8EC]">{o.order_id}</td>
                      <td className="text-[#A8BDD4]">{(o.plan_id && planById.get(o.plan_id)?.name) || '—'}</td>
                      <td className="mono text-[#F0F5FF]">{fmtCurrency(Number(o.amount))}</td>
                      <td className="text-[#A8BDD4]">{o.months} mo</td>
                      <td><Badge tone={meta.tone}>{meta.label}</Badge></td>
                      <td className="mono text-[11px] text-[#8AA3C0]">{o.utr || '—'}</td>
                      <td className="mono text-[11px] text-[#8AA3C0]">{fmtDateUTC(o.created_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel-inset mt-5 flex items-start gap-2.5 px-4 py-3 text-[11px] leading-relaxed text-[#8AA3C0]">
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
        How payment works: you pay by UPI on the YouPI-PG checkout page. The gateway sends a signed webhook to VeFixx. The plan
        is marked paid only on the verified, reconciled payment event. Keep the YouPI merchant admin open to reconcile the bank
        statement (CSV import), because UPI alerts alone do not confirm settlement.
      </div>
    </div>
  );
}
