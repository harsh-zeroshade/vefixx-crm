import { Platform } from 'react-native';
import type { AttendanceRecord, AttendanceSummary, Employee } from '../types';
import { formatCurrency, toLocalDateKey } from './format';

export interface SalarySlipData {
  monthKey: string; // YYYY-MM
  monthLabel: string;
  employeeName: string;
  employeeCode: string;
  designation: string;
  employeeEmail?: string;
  bankAccount?: string | null;
  bankIfsc?: string | null;
  daysPresent: number;
  totalHours: number;
  earnedSalary: number;
  lateCount: number;
  overtimeCount: number;
  lateMinutes: number;
  overtimeMinutes: number;
  hourlyRate: number;
  generatedAt: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const r2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100;

export function monthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export function buildSalarySlipData(
  employee: Employee | null,
  monthKey: string,
  records: AttendanceRecord[],
  summary: AttendanceSummary | null,
  hourlyRate: number
): SalarySlipData {
  const monthRecords = records.filter((r) => r.date.slice(0, 7) === monthKey && r.status === 'completed');
  const days = new Set(monthRecords.map((r) => r.date));
  const totalHours = monthRecords.reduce((sum, r) => sum + r.totalHours, 0);
  const earnedSalary = monthRecords.reduce((sum, r) => sum + r.earnedSalary, 0);
  const isCurrentMonth = monthKey === toLocalDateKey(new Date()).slice(0, 7);
  const s = summary && isCurrentMonth ? summary : null;
  return {
    monthKey,
    monthLabel: monthLabel(monthKey),
    employeeName: employee?.name ?? 'Employee',
    employeeCode: employee?.employeeCode ?? '—',
    designation: employee?.designation || employee?.role || 'Field Employee',
    employeeEmail: employee?.email ?? '',
    bankAccount: employee?.bankAccount ?? null,
    bankIfsc: employee?.bankIfsc ?? null,
    daysPresent: days.size,
    totalHours,
    earnedSalary,
    lateCount: s?.lateCount ?? 0,
    overtimeCount: s?.overtimeCount ?? 0,
    lateMinutes: s?.lateMinutes ?? 0,
    overtimeMinutes: s?.overtimeMinutes ?? 0,
    hourlyRate,
    generatedAt: new Date().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
  };
}

/** Indian statutory split used on the employee slip (same rules as the admin payroll). */
export function salarySlipBreakdown(earned: number) {
  const gross = r2(earned);
  const basic = r2(gross * 0.5);
  const hra = r2(basic * 0.4);
  const otherAllowances = r2(gross - basic - hra);
  const pfEmployee = r2(basic * 0.12);
  const pfEmployer = Math.min(r2(basic * 0.12), 1800);
  const esiEmployee = gross > 0 && gross <= 21000 ? r2(gross * 0.0075) : 0;
  const esiEmployer = gross > 0 && gross <= 21000 ? r2(gross * 0.0325) : 0;
  const professionalTax = gross > 10000 ? 200 : 0;
  const totalDeductions = r2(pfEmployee + esiEmployee + professionalTax);
  const netPay = Math.max(0, r2(gross - totalDeductions));
  return {
    gross,
    basic,
    hra,
    otherAllowances,
    pfEmployee,
    pfEmployer,
    esiEmployee,
    esiEmployer,
    professionalTax,
    totalDeductions,
    netPay,
  };
}

function maskAccount(account: string | null | undefined): string {
  const value = String(account || '').replace(/\s/g, '');
  if (!value) return 'Not added';
  return value.length <= 4 ? value : `••••${value.slice(-4)}`;
}

export function buildSalarySlipHtml(data: SalarySlipData): string {
  const b = salarySlipBreakdown(data.earnedSalary);
  const money = (v: number) => escapeHtml(formatCurrency(v));
  const slipNo = `VF-${data.monthKey.replace('-', '')}-${String(data.employeeCode || '').replace(/[^A-Za-z0-9]/g, '').slice(-6) || '0000'}`;
  const infoRow = (label: string, value: string) =>
    `<div class="kv"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`;
  const row = (label: string, amount: number) =>
    `<tr><td>${label}</td><td class="amt">${money(amount)}</td></tr>`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>VeFixx Salary Slip - ${escapeHtml(data.monthLabel)}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;padding:24px 12px;background:#eef2f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a}
  .slip{max-width:800px;margin:0 auto;background:#ffffff;border:1px solid #d7dfea;border-radius:12px;overflow:hidden}
  .hd{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;padding:22px 28px;background:#0b1b33;color:#ffffff}
  .brand{font-size:24px;font-weight:800;letter-spacing:0.6px}
  .brand small{display:block;margin-top:3px;font-size:11px;font-weight:500;letter-spacing:0.6px;color:#9db9e2}
  .title{text-align:right}
  .title h1{margin:0;font-size:17px;font-weight:800;letter-spacing:2px;text-transform:uppercase;color:#ffffff}
  .title div{margin-top:5px;font-size:11px;color:#9db9e2}
  .sec{padding:18px 28px;border-bottom:1px solid #e5eaf1}
  .sec h2{margin:0 0 10px;font-size:11px;font-weight:800;letter-spacing:1.3px;text-transform:uppercase;color:#2563eb}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px 32px}
  .kv{display:flex;justify-content:space-between;gap:14px;padding:5px 0;border-bottom:1px dashed #e5eaf1;font-size:12.5px}
  .kv span{color:#64748b}
  .kv strong{font-weight:600;text-align:right;color:#0f172a}
  .cols{display:grid;grid-template-columns:1fr 1fr;gap:26px}
  table{width:100%;border-collapse:collapse;font-size:12.5px}
  th{padding:6px 0;text-align:left;font-size:10px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#64748b;border-bottom:1px solid #cbd5e1}
  th:last-child,td:last-child{text-align:right}
  td{padding:7px 0;border-bottom:1px solid #eef2f6;color:#1e293b}
  td.amt{font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap}
  tr.total td{padding-top:9px;font-weight:800;border-top:1.5px solid #0f172a;border-bottom:none}
  .net{margin:18px 28px;padding:16px 20px;display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px}
  .net span{font-size:12px;font-weight:800;letter-spacing:1.1px;text-transform:uppercase;color:#1d4ed8}
  .net strong{font-size:26px;font-weight:800;color:#1d4ed8;font-variant-numeric:tabular-nums}
  .ft{padding:14px 28px 22px;font-size:10.5px;line-height:1.65;color:#64748b}
  .sign{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;margin-top:20px;font-size:11px;color:#475569}
  @media (max-width:560px){.grid,.cols{grid-template-columns:1fr}.title{text-align:left}.sec,.hd,.ft{padding-left:16px;padding-right:16px}.net{margin-left:16px;margin-right:16px}}
  @media print{body{padding:0;background:#ffffff}.slip{border:none;border-radius:0}}
</style></head>
<body>
  <div class="slip">
    <div class="hd">
      <div class="brand">VeFixx<small>Field Workforce Platform · Salary Slip</small></div>
      <div class="title">
        <h1>Salary Slip</h1>
        <div>${escapeHtml(data.monthLabel)} · ${escapeHtml(slipNo)}</div>
      </div>
    </div>

    <div class="sec">
      <h2>Employee details</h2>
      <div class="grid">
        <div>
          ${infoRow('Employee name', data.employeeName)}
          ${infoRow('Employee ID', data.employeeCode)}
          ${infoRow('Designation', data.designation)}
        </div>
        <div>
          ${infoRow('Pay period', data.monthLabel)}
          ${infoRow('Days present', `${data.daysPresent}`)}
          ${infoRow('Bank account', maskAccount(data.bankAccount))}
        </div>
      </div>
    </div>

    <div class="sec">
      <h2>Earnings &amp; deductions</h2>
      <div class="cols">
        <div>
          <table>
            <thead><tr><th>Earnings</th><th>Amount (INR)</th></tr></thead>
            <tbody>
              ${row('Basic salary (50% of gross)', b.basic)}
              ${row('House rent allowance (40% of basic)', b.hra)}
              ${row('Other allowances &amp; overtime', b.otherAllowances)}
              <tr class="total"><td>Gross earnings</td><td class="amt">${money(b.gross)}</td></tr>
            </tbody>
          </table>
        </div>
        <div>
          <table>
            <thead><tr><th>Deductions</th><th>Amount (INR)</th></tr></thead>
            <tbody>
              ${row('Provident Fund (12% of basic)', b.pfEmployee)}
              ${row('ESI employee (0.75%)', b.esiEmployee)}
              ${row('Professional tax', b.professionalTax)}
              <tr class="total"><td>Total deductions</td><td class="amt">${money(b.totalDeductions)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="net">
      <span>Net salary payable</span>
      <strong>${money(b.netPay)}</strong>
    </div>

    <div class="sec">
      <h2>Attendance summary</h2>
      <div class="grid">
        <div>
          ${infoRow('Days present', `${data.daysPresent}`)}
          ${infoRow('Total hours worked', `${data.totalHours.toFixed(2)} h`)}
          ${infoRow('Hourly rate', formatCurrency(data.hourlyRate))}
        </div>
        <div>
          ${infoRow('Late days', `${data.lateCount}${data.lateMinutes > 0 ? ` (${data.lateMinutes} min)` : ''}`)}
          ${infoRow('Overtime days', `${data.overtimeCount}${data.overtimeMinutes > 0 ? ` (${data.overtimeMinutes} min)` : ''}`)}
          ${infoRow('Employer PF / ESI (info)', `${formatCurrency(b.pfEmployer)} / ${formatCurrency(b.esiEmployer)}`)}
        </div>
      </div>
    </div>

    <div class="ft">
      Statutory deductions use current India rules: Provident Fund 12% of basic (employee), ESI 0.75% of gross when gross is up to ₹21,000, and professional tax of ₹200 when gross is above ₹10,000. Employer PF is capped at ₹1,800 per month. Deductions may vary by state and company policy. This is a system generated salary slip from the VeFixx employee app. For payroll queries, contact your company administrator.
      <div class="sign">
        <span>Generated on ${escapeHtml(data.generatedAt)}</span>
        <span>System generated · no signature required</span>
      </div>
    </div>
  </div>
</body></html>`;
}

/** Saves the slip as a PDF on phone and opens the share/save sheet. */
export async function downloadSalarySlip(data: SalarySlipData): Promise<string> {
  const html = buildSalarySlipHtml(data);
  const fileBase = `Vefixx-Salary-Slip-${data.monthKey}`;

  if (Platform.OS === 'web') {
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.focus();
      setTimeout(() => win.print(), 350);
    } else {
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileBase}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }
    return 'opened';
  }

  const Print = await import('expo-print');
  const Sharing = await import('expo-sharing');
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Save ${fileBase}.pdf`,
      UTI: 'com.adobe.pdf',
    });
    return uri;
  }
  return uri;
}
