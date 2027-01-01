import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Calculator,
  Clock,
  Download,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Modal,
  Skeleton,
  Spinner,
  useToast,
} from '../components/ui';
import { endpoints, errorMessage } from '../lib/api';
import { currentMonthUTC, downloadCsv, fmtCurrency, fmtDateTimeUTC, fmtHours, fmtTimeUTC, monthLabel } from '../lib/format';
import type { PayrollData, PayrollRow } from '../lib/types';

const FORMULAS = [
  {
    title: 'Hourly rate',
    formula: 'hourly_rate = monthly_base_salary ÷ (working_days_in_month × standard_shift_hours)',
  },
  {
    title: 'Net working hours',
    formula: 'net_working_hours = (punch_out_time − punch_in_time) − break_hours',
  },
  {
    title: 'Daily earned salary',
    formula: 'daily_earned_salary = net_working_hours × hourly_rate',
  },
];

export default function Payroll() {
  const { push } = useToast();
  const [month, setMonth] = useState(currentMonthUTC());
  const [data, setData] = useState<PayrollData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<PayrollRow | null>(null);
  const [companyName, setCompanyName] = useState('VeFixx');

  useEffect(() => {
    endpoints
      .profile()
      .then((res) => {
        if (res.company?.name) setCompanyName(res.company.name);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(
    async (silent = false, m: string = month) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await endpoints.payroll(m);
        setData(res);
        setError(null);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [month]
  );

  useEffect(() => {
    setLoading(true);
    load(false, month);
  }, [month, load]);

  // Auto-refresh payroll every 20s so punch-outs update earnings live.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void load(true, month);
    }, 20000);
    return () => window.clearInterval(t);
  }, [month, load]);

  const maxEarned = useMemo(() => {
    if (!data) return 0;
    return Math.max(1, ...data.rows.map((r) => r.earned_salary));
  }, [data]);

  const printSalarySlip = (row: PayrollRow, month: string) => {
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const gross = r2(row.earned_salary || 0);
    const basic = r2(gross * 0.5);
    const hra = r2(basic * 0.4);
    const other = r2(gross - basic - hra);
    const pfEmployee = r2(basic * 0.12);
    const esiEmployee = gross > 0 && gross <= 21000 ? r2(gross * 0.0075) : 0;
    const pt = gross > 10000 ? 200 : 0;
    const totalDeductions = r2(pfEmployee + esiEmployee + pt);
    const netPay = Math.max(0, r2(gross - totalDeductions));
    const pfEmployer = Math.min(r2(basic * 0.12), 1800);
    const esiEmployer = gross > 0 && gross <= 21000 ? r2(gross * 0.0325) : 0;
    const esc = (v: unknown) =>
      String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const inr = (v: number) =>
      new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(v);
    const slipNo = `VF-${month.replace('-', '')}-${String(row.user_id).padStart(4, '0')}`;
    const html = `<!doctype html><html><head><meta charset="utf-8" /><title>Salary Slip ${esc(slipNo)}</title>
<style>
  *{box-sizing:border-box} body{margin:0;padding:24px;background:#eef2f7;font-family:Arial,Helvetica,sans-serif;color:#0f172a}
  .slip{max-width:820px;margin:0 auto;background:#fff;border:1px solid #d7dfea;border-radius:10px;overflow:hidden}
  .hd{display:flex;justify-content:space-between;gap:16px;padding:20px 26px;background:#0b1b33;color:#fff}
  .brand{font-size:22px;font-weight:800;letter-spacing:.4px} .sub{font-size:11px;color:#9db9e2;margin-top:3px}
  .slip-title{text-align:right} .slip-title h1{margin:0;font-size:16px;letter-spacing:1.6px;text-transform:uppercase;color:#fff}
  .slip-title div{font-size:11px;color:#9db9e2;margin-top:4px}
  .sec{padding:18px 26px;border-bottom:1px solid #e5eaf1}
  .sec h2{margin:0 0 10px;font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:#2563eb}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 28px;font-size:12.5px}
  .row{display:flex;justify-content:space-between;gap:12px;padding:5px 0;border-bottom:1px dashed #e5eaf1}
  .row span:first-child{color:#64748b} .row span:last-child{font-weight:600;text-align:right}
  .cols{display:grid;grid-template-columns:1fr 1fr;gap:24px}
  table{width:100%;border-collapse:collapse;font-size:12.5px}
  th{text-align:left;font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#64748b;padding:6px 0;border-bottom:1px solid #cbd5e1}
  th:last-child,td:last-child{text-align:right} td{padding:7px 0;border-bottom:1px solid #eef2f6;color:#1e293b}
  .total td{font-weight:700;border-top:1.5px solid #0f172a;border-bottom:none;padding-top:9px}
  .net{margin:18px 26px;padding:16px 20px;display:flex;justify-content:space-between;align-items:center;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px}
  .net span{font-size:12px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#1d4ed8}
  .net strong{font-size:24px;color:#1d4ed8}
  .ft{padding:14px 26px 22px;font-size:10.5px;line-height:1.6;color:#64748b}
  .sign{display:flex;justify-content:space-between;margin-top:18px;font-size:11px;color:#475569}
  @media print{body{background:#fff;padding:0}.slip{border:none;border-radius:0}}
</style></head><body><div class="slip">
<div class="hd"><div><div class="brand">${esc(companyName)}</div><div class="sub">Salary slip generated from VeFixx HRMS</div></div>
<div class="slip-title"><h1>Salary Slip</h1><div>${esc(monthLabel(month))} · ${esc(slipNo)}</div></div></div>
<div class="sec"><h2>Employee details</h2><div class="grid">
<div><div class="row"><span>Employee name</span><span>${esc(row.full_name)}</span></div>
<div class="row"><span>Employee code</span><span>${esc(row.employee_code || '—')}</span></div>
<div class="row"><span>Email</span><span>${esc(row.email)}</span></div></div>
<div><div class="row"><span>Work site</span><span>${esc(row.site_name)}</span></div>
<div class="row"><span>Pay period</span><span>${esc(monthLabel(month))}</span></div>
<div class="row"><span>Working days</span><span>${row.days_worked} of ${row.working_days_in_month} · ${row.standard_shift_hours}h shift</span></div></div>
</div></div>
<div class="sec"><h2>Earnings &amp; deductions</h2><div class="cols">
<div><table><thead><tr><th>Earnings</th><th>Amount (INR)</th></tr></thead><tbody>
<tr><td>Basic salary (50% of gross)</td><td>${esc(inr(basic))}</td></tr>
<tr><td>House rent allowance (40% of basic)</td><td>${esc(inr(hra))}</td></tr>
<tr><td>Other allowances &amp; overtime</td><td>${esc(inr(other))}</td></tr>
<tr class="total"><td>Gross earnings</td><td>${esc(inr(gross))}</td></tr>
</tbody></table></div>
<div><table><thead><tr><th>Deductions</th><th>Amount (INR)</th></tr></thead><tbody>
<tr><td>Provident Fund (12% of basic)</td><td>${esc(inr(pfEmployee))}</td></tr>
<tr><td>ESI employee (0.75%)</td><td>${esc(inr(esiEmployee))}</td></tr>
<tr><td>Professional tax</td><td>${esc(inr(pt))}</td></tr>
<tr class="total"><td>Total deductions</td><td>${esc(inr(totalDeductions))}</td></tr>
</tbody></table></div></div></div>
<div class="net"><span>Net salary payable</span><strong>${esc(inr(netPay))}</strong></div>
<div class="sec"><h2>Attendance &amp; employer contributions</h2><div class="grid">
<div><div class="row"><span>Days worked</span><span>${row.days_worked}</span></div>
<div class="row"><span>Completed shifts</span><span>${row.shifts_completed}</span></div>
<div class="row"><span>Net working hours</span><span>${fmtHours(row.total_net_hours)}</span></div></div>
<div><div class="row"><span>Employer PF contribution (info)</span><span>${esc(inr(pfEmployer))}</span></div>
<div class="row"><span>Employer ESI contribution (info)</span><span>${esc(inr(esiEmployer))}</span></div>
<div class="row"><span>Bank account</span><span>${row.bank_account ? '••••' + esc(row.bank_account.slice(-4)) : 'Not added'}</span></div></div>
</div></div>
<div class="ft">Statutory deductions are calculated at the current India rates: Provident Fund 12% of basic (employee), ESI 0.75% of gross when gross is up to ₹21,000, and professional tax of ₹200 when gross is above ₹10,000. Employer PF is capped at ₹1,800 per month. Deductions may vary by state and company policy. This is a system generated salary slip. For payroll queries, contact your company administrator.<div class="sign"><span>Generated on ${esc(fmtDateTimeUTC(new Date().toISOString()))}</span><span>Authorised signatory</span></div></div>
</div></body></html>`;
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      window.setTimeout(() => win.print(), 350);
    } else {
      push({ tone: 'error', title: 'Popup blocked', message: 'Allow pop-ups for this site to open the salary slip.' });
    }
  };

  const exportCsv = () => {
    if (!data) return;
    const rows: unknown[][] = [
      ['VeFixx payroll export'],
      ['Month', data.month, 'Working days in month', data.working_days_in_month, 'Generated at (IST)', fmtDateTimeUTC(data.generated_at)],
      [],
      [
        'Employee code',
        'Employee',
        'Email',
        'Site',
        'Monthly base salary (INR)',
        'Working days in month',
        'Standard shift hours',
        'Hourly rate (INR)',
        'Days worked',
        'Shifts completed',
        'Total net hours',
        'Total break hours',
        'Avg hours per day',
        'Earned salary (INR)',
      ],
      ...data.rows.map((r) => [
        r.employee_code || '',
        r.full_name,
        r.email,
        r.site_name,
        r.monthly_base_salary.toFixed(2),
        r.working_days_in_month,
        r.standard_shift_hours,
        r.hourly_rate.toFixed(4),
        r.days_worked,
        r.shifts_completed,
        r.total_net_hours.toFixed(3),
        r.total_break_hours.toFixed(2),
        r.avg_hours_per_day.toFixed(2),
        r.earned_salary.toFixed(2),
      ]),
      [],
      [
        'TOTAL',
        `${data.totals.total_employees} employees`,
        '',
        '',
        data.totals.total_base_salary.toFixed(2),
        '',
        '',
        '',
        data.totals.total_days_worked,
        '',
        data.totals.total_net_hours.toFixed(2),
        '',
        '',
        data.totals.total_earned_salary.toFixed(2),
      ],
    ];
    downloadCsv(`vefixx-payroll-${data.month}.csv`, rows);
    push({
      tone: 'success',
      title: 'CSV exported',
      message: `vefixx-payroll-${data.month}.csv · ${data.rows.length} employees · ${fmtCurrency(data.totals.total_earned_salary)}`,
    });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Compensation"
        title="Monthly payroll"
        subtitle="Earned salary is priced automatically at every punch-out and rolled up per calendar month (IST). Amounts in INR."
        actions={
          <>
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2 py-1.5">
              <CalendarDays className="ml-1.5 h-4 w-4 text-[#8AA3C0]" />
              <input
                type="month"
                aria-label="Payroll month"
                className="mono bg-transparent px-1 py-1 text-sm text-[#F0F5FF] outline-none"
                value={month}
                onChange={(e) => {
                  if (e.target.value) setMonth(e.target.value);
                }}
              />
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => load()} disabled={refreshing}>
              {refreshing ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
              Refresh
            </button>
            <button type="button" className="btn btn-primary" onClick={exportCsv} disabled={!data || loading}>
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {loading || !data ? (
        <div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="panel p-5">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="mt-4 h-9 w-32" />
                <Skeleton className="mt-4 h-3 w-36" />
              </div>
            ))}
          </div>
          <div className="panel mt-5 space-y-3 p-5">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Summary cards */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="panel relative overflow-hidden p-5">
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-lime-glow/80 via-transparent to-transparent" />
              <div className="flex items-start justify-between gap-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8AA3C0]">Total payroll · {monthLabel(data.month)}</div>
                <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
                  <Wallet className="h-[18px] w-[18px]" />
                </div>
              </div>
              <div className="mt-3 font-display text-[34px] font-semibold leading-none tracking-tight text-[#F0F5FF]">
                {fmtCurrency(data.totals.total_earned_salary)}
              </div>
              <div className="mt-3 text-xs text-[#8AA3C0]">
                of {fmtCurrency(data.totals.total_base_salary)} full monthly base
              </div>
            </div>

            <div className="panel relative overflow-hidden p-5">
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-cyan-glow/80 via-transparent to-transparent" />
              <div className="flex items-start justify-between gap-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8AA3C0]">Net hours worked</div>
                <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#38BDF8]/25 bg-[#38BDF8]/10 text-[#38BDF8]">
                  <Clock className="h-[18px] w-[18px]" />
                </div>
              </div>
              <div className="mt-3 font-display text-[34px] font-semibold leading-none tracking-tight text-[#F0F5FF]">
                {data.totals.total_net_hours.toFixed(2)}
                <span className="ml-1 text-base text-[#8AA3C0]">h</span>
              </div>
              <div className="mt-3 text-xs text-[#8AA3C0]">
                across {data.totals.total_days_worked} shifts · {data.totals.total_employees} staff on payroll
              </div>
            </div>

            <div className="panel relative overflow-hidden p-5">
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-amber-glow/80 via-transparent to-transparent" />
              <div className="flex items-start justify-between gap-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8AA3C0]">Working days in {monthLabel(data.month).split(' ')[0]}</div>
                <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#FBBF24]/25 bg-[#FBBF24]/10 text-[#FBBF24]">
                  <CalendarDays className="h-[18px] w-[18px]" />
                </div>
              </div>
              <div className="mt-3 font-display text-[34px] font-semibold leading-none tracking-tight text-[#F0F5FF]">
                {data.working_days_in_month}
              </div>
              <div className="mt-3 text-xs text-[#8AA3C0]">Monday–Saturday working days (Sunday off) used as the payroll divisor</div>
            </div>

            <div className="panel relative overflow-hidden p-5">
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-violet-glow/80 via-transparent to-transparent" />
              <div className="flex items-start justify-between gap-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8AA3C0]">Staff with completed shifts</div>
                <div className="grid h-9 w-9 place-items-center rounded-xl border border-violet-glow/25 bg-violet-glow/10 text-[#A78BFA]">
                  <Users className="h-[18px] w-[18px]" />
                </div>
              </div>
              <div className="mt-3 font-display text-[34px] font-semibold leading-none tracking-tight text-[#F0F5FF]">
                {data.totals.employees_with_shifts}
                <span className="ml-1 text-base text-[#8AA3C0]">/ {data.totals.total_employees}</span>
              </div>
              <div className="mt-3 text-xs text-[#8AA3C0]">Open shifts are excluded until they are punched out</div>
            </div>
          </div>

          {/* Formula strip */}
          <div className="panel mt-5 p-5">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8AA3C0]">
              <Calculator className="h-3.5 w-3.5 text-[#3B82F6]" />
              How each shift is priced
            </div>
            <div className="mt-4 grid gap-3 lg:grid-cols-3">
              {FORMULAS.map((f, i) => (
                <div key={f.title} className="panel-inset p-4">
                  <div className="flex items-center gap-2">
                    <span className="mono grid h-6 w-6 place-items-center rounded-lg bg-[#3B82F6]/10 text-[11px] font-semibold text-[#3B82F6]">
                      {i + 1}
                    </span>
                    <span className="text-sm font-semibold text-[#F0F5FF]">{f.title}</span>
                  </div>
                  <code className="mono mt-2.5 block break-words text-[11.5px] leading-relaxed text-[#A8BDD4]">{f.formula}</code>
                </div>
              ))}
            </div>
          </div>

          {/* Payroll table */}
          <div className="panel mt-5 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
              <div>
                <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Earned salary breakdown</h2>
                <p className="mt-0.5 text-xs text-[#8AA3C0]">
                  {monthLabel(data.month)} · generated {fmtTimeUTC(data.generated_at)}
                </p>
              </div>
              <Badge tone="lime">
                <FileSpreadsheet className="h-3 w-3" />
                {data.rows.length} employees
              </Badge>
            </div>

            {data.rows.length === 0 ? (
              <EmptyState
                icon={<Wallet className="h-5 w-5" />}
                title="No employees on payroll"
                message="Add field employees and assign them to a geofence site to start accruing salary."
              />
            ) : (
              <>
                <div className="hidden overflow-x-auto scroll-thin border-t border-white/[0.06] md:block">
                  <table className="table-base min-w-[1080px]">
                    <thead>
                      <tr>
                        <th>Employee</th>
                        <th>Site</th>
                        <th className="text-right">Base salary</th>
                        <th className="text-right">Days × shift</th>
                        <th className="text-right">Hourly rate</th>
                        <th className="text-right">Days worked</th>
                        <th className="text-right">Net hours</th>
                        <th className="text-right">Earned salary</th>
                        <th className="w-[150px]">Share of payroll</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((row) => {
                        const pct = data.totals.total_earned_salary > 0 ? (row.earned_salary / data.totals.total_earned_salary) * 100 : 0;
                        const barPct = (row.earned_salary / maxEarned) * 100;
                        return (
                          <tr key={row.user_id} className={`cursor-pointer hover:bg-white/[0.04] ${row.shifts_completed === 0 ? 'opacity-60' : ''}`} onClick={() => setSelected(row)}>
                            <td>
                              <div className="flex items-center gap-2.5">
                                <Avatar name={row.full_name} size="sm" />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="truncate text-sm font-medium text-[#F0F5FF]">{row.full_name}</span>
                                    {row.active_shift_open && (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#38BDF8]">
                                        <span className="blink h-1.5 w-1.5 rounded-full bg-[#38BDF8]" /> on shift
                                      </span>
                                    )}
                                  </div>
                                  <div className="mono text-[11px] text-[#8AA3C0]">
                                    {row.employee_code || '—'} · {row.email}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="max-w-[170px] truncate text-[#A8BDD4]">{row.site_name}</td>
                            <td className="mono text-right text-[#C8D8EC]">{fmtCurrency(row.monthly_base_salary)}</td>
                            <td className="mono text-right text-[#A8BDD4]">
                              {row.working_days_in_month} × {row.standard_shift_hours}h
                            </td>
                            <td className="mono text-right text-[#F0F5FF]">{fmtCurrency(row.hourly_rate)}</td>
                            <td className="mono text-right text-[#C8D8EC]">
                              {row.days_worked}
                              <span className="ml-1 text-[10px] text-[#8AA3C0]">({row.shifts_completed} shifts)</span>
                            </td>
                            <td className="mono text-right text-[#F0F5FF]">{fmtHours(row.total_net_hours)}</td>
                            <td className="mono text-right text-sm font-semibold text-[#3B82F6]">{fmtCurrency(row.earned_salary)}</td>
                            <td>
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-lime-deep to-lime-glow"
                                    style={{ width: `${barPct}%` }}
                                  />
                                </div>
                                <span className="mono w-10 text-right text-[11px] text-[#8AA3C0]">{pct.toFixed(1)}%</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-white/[0.03]">
                        <td className="px-3.5 py-3.5 text-sm font-semibold text-[#F0F5FF]" colSpan={2}>
                          Totals · {data.totals.total_employees} employees
                        </td>
                        <td className="mono px-3.5 py-3.5 text-right text-[#F0F5FF]">{fmtCurrency(data.totals.total_base_salary)}</td>
                        <td />
                        <td />
                        <td className="mono px-3.5 py-3.5 text-right text-[#F0F5FF]">{data.totals.total_days_worked}</td>
                        <td className="mono px-3.5 py-3.5 text-right text-[#F0F5FF]">{fmtHours(data.totals.total_net_hours)}</td>
                        <td className="mono px-3.5 py-3.5 text-right text-base font-semibold text-[#3B82F6]">
                          {fmtCurrency(data.totals.total_earned_salary)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="divide-y divide-white/[0.06] border-t border-white/[0.06] md:hidden">
                  {data.rows.map((row) => (
                    <div key={row.user_id} className={`cursor-pointer p-4 ${row.shifts_completed === 0 ? 'opacity-60' : ''}`} onClick={() => setSelected(row)}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={row.full_name} size="sm" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-[#F0F5FF]">{row.full_name}</div>
                            <div className="truncate text-[11px] text-[#8AA3C0]">
                              {row.site_name} · {row.employee_code || '—'}
                            </div>
                          </div>
                        </div>
                        <div className="mono text-right text-sm font-semibold text-[#3B82F6]">{fmtCurrency(row.earned_salary)}</div>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                        <div className="panel-inset p-2.5">
                          <div className="text-[10px] uppercase tracking-[0.1em] text-[#8AA3C0]">Base</div>
                          <div className="mono mt-0.5 text-[#F0F5FF]">{fmtCurrency(row.monthly_base_salary, 0)}</div>
                        </div>
                        <div className="panel-inset p-2.5">
                          <div className="text-[10px] uppercase tracking-[0.1em] text-[#8AA3C0]">Hourly</div>
                          <div className="mono mt-0.5 text-[#F0F5FF]">{fmtCurrency(row.hourly_rate)}</div>
                        </div>
                        <div className="panel-inset p-2.5">
                          <div className="text-[10px] uppercase tracking-[0.1em] text-[#8AA3C0]">Net hours</div>
                          <div className="mono mt-0.5 text-[#F0F5FF]">{row.total_net_hours.toFixed(2)} h</div>
                        </div>
                      </div>
                      <div className="mt-2 text-[11px] text-[#8AA3C0]">
                        {row.days_worked} day{row.days_worked === 1 ? '' : 's'} worked · {row.shifts_completed} shift
                        {row.shifts_completed === 1 ? '' : 's'} · {row.working_days_in_month} × {row.standard_shift_hours}h divisor
                      </div>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-3 bg-white/[0.03] p-4">
                    <span className="text-sm font-semibold text-[#F0F5FF]">Total payroll</span>
                    <span className="mono font-display text-lg font-semibold text-[#3B82F6]">
                      {fmtCurrency(data.totals.total_earned_salary)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="mt-4 flex items-start gap-2.5 px-1 text-[11px] leading-relaxed text-[#8AA3C0]">
            <Calculator className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]/70" />
            <span>
              Working days are counted as Monday–Saturday (Sunday off) in {monthLabel(data.month)}. Each employee&apos;s hourly rate
              uses their own monthly base salary and standard shift hours. Open shifts accrue live on the dashboard but are
              only added to payroll once punched out.
            </span>
          </div>
        </>
      )}

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? selected.full_name : 'Bank details'}
        subtitle={selected ? `${selected.employee_code || '—'} · ${selected.site_name}` : undefined}
        maxWidth="max-w-md"
      >
        {selected && (
          <div className="space-y-3 text-sm">
            <div className="flex justify-end">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => printSalarySlip(selected, data?.month || month)}>
                <Printer className="h-3.5 w-3.5" />
                Print salary slip / Save PDF
              </button>
            </div>
            <div className="panel-inset p-4">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#8AA3C0]">Name as in bank account</div>
              <div className="mt-1 text-[#F0F5FF]">{selected.bank_account_name || '—'}</div>
            </div>
            <div className="panel-inset p-4">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#8AA3C0]">Bank account number</div>
              <div className="mono mt-1 text-[#F0F5FF]">{selected.bank_account || '—'}</div>
            </div>
            <div className="panel-inset p-4">
              <div className="text-[10px] uppercase tracking-[0.1em] text-[#8AA3C0]">IFSC</div>
              <div className="mono mt-1 text-[#F0F5FF]">{selected.bank_ifsc || '—'}</div>
            </div>
            <div className="mt-2 text-[11px] text-[#8AA3C0]">
              Monthly base salary: {fmtCurrency(selected.monthly_base_salary)} · Earned this month: {fmtCurrency(selected.earned_salary)}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
