import { Platform } from 'react-native';
import type { AttendanceRecord, AttendanceSummary, Employee } from '../types';
import { formatCurrency, toLocalDateKey } from './format';

export interface SalarySlipData {
  monthKey: string; // YYYY-MM
  monthLabel: string;
  employeeName: string;
  employeeCode: string;
  designation: string;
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

export function buildSalarySlipHtml(data: SalarySlipData): string {
  const row = (label: string, value: string) =>
    `<tr><td style="padding:10px 0;color:#4A5568;font-size:13px;border-bottom:1px solid #E2E8F0">${escapeHtml(label)}</td>` +
    `<td style="padding:10px 0;color:#0A1628;font-size:13px;font-weight:600;text-align:right;border-bottom:1px solid #E2E8F0">${escapeHtml(value)}</td></tr>`;
  return `<!doctype html>
<html><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>SERA Salary Slip - ${escapeHtml(data.monthLabel)}</title></head>
<body style="margin:0;padding:28px;background:#F0F4F8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
  <div style="max-width:640px;margin:0 auto;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E2E8F0">
    <div style="background:#1A56DB;padding:24px 26px;color:#FFFFFF">
      <div style="font-size:24px;font-weight:800;letter-spacing:0.6px">SERA</div>
      <div style="font-size:12px;opacity:0.85;margin-top:2px">Shift Entry Record Account · by Vefixx</div>
      <div style="font-size:16px;font-weight:700;margin-top:14px">Salary Slip — ${escapeHtml(data.monthLabel)}</div>
    </div>
    <div style="padding:24px 26px">
      <table style="width:100%;border-collapse:collapse;margin-bottom:18px">
        ${row('Employee name', data.employeeName)}
        ${row('Employee ID', data.employeeCode)}
        ${row('Designation', data.designation)}
        ${row('Working days present', String(data.daysPresent))}
        ${row('Total hours worked', `${data.totalHours.toFixed(2)} h`)}
        ${row('Hourly rate', formatCurrency(data.hourlyRate))}
        ${row('Late days', `${data.lateCount}${data.lateMinutes > 0 ? ` (${data.lateMinutes} min)` : ''}`)}
        ${row('Overtime days', `${data.overtimeCount}${data.overtimeMinutes > 0 ? ` (${data.overtimeMinutes} min)` : ''}`)}
      </table>
      <div style="display:flex;justify-content:space-between;align-items:center;background:#EBF4FF;border:1px solid #C7DEFA;border-radius:14px;padding:16px 18px">
        <div style="font-size:13px;font-weight:700;color:#1241B0;text-transform:uppercase;letter-spacing:0.6px">Net salary earned</div>
        <div style="font-size:24px;font-weight:800;color:#1241B0">${formatCurrency(data.earnedSalary)}</div>
      </div>
      <p style="margin:18px 0 0;font-size:11px;line-height:1.6;color:#8898AA">Generated on ${escapeHtml(data.generatedAt)} by the SERA employee app. This slip shows salary earned from recorded shifts for the month. Contact your administrator for payroll queries.</p>
    </div>
  </div>
</body></html>`;
}

/** Saves the slip as a PDF on phone and opens the share/save sheet. */
export async function downloadSalarySlip(data: SalarySlipData): Promise<string> {
  const html = buildSalarySlipHtml(data);
  const fileBase = `SERA-Salary-Slip-${data.monthKey}`;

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
