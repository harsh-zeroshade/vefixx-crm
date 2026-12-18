export function fmtCurrency(value: number | null | undefined, digits = 2): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(value) || 0);
}

export function fmtNumber(value: number | null | undefined, digits = 1): string {
  return (Number(value) || 0).toFixed(digits);
}

export function fmtHours(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined) return '—';
  return `${(Number(value) || 0).toFixed(digits)} h`;
}

export function fmtMeters(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const n = Number(value);
  return n >= 1000 ? `${(n / 1000).toFixed(2)} km` : `${Math.round(n)} m`;
}

/** All times displayed in IST (UTC+5:30) — the standard for Indian businesses. */
export function fmtTimeUTC(ts: string | null | undefined): string {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
    hour12: true,
  }) + ' IST';
}

export function fmtDateUTC(ts: string | null | undefined): string {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }).slice(0, 10);
}

export function fmtDateTimeUTC(ts: string | null | undefined): string {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }) + ' IST';
}

export function fmtShortDateUTC(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' });
}

export function fmtLongDateUTC(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

export function timeAgo(ts: string | null | undefined, now: number = Date.now()): string {
  if (!ts) return 'never';
  const t = new Date(ts).getTime();
  if (Number.isNaN(t)) return 'never';
  const diff = Math.max(0, Math.floor((now - t) / 1000));
  if (diff < 10) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export function elapsedHoursSince(ts: string | null | undefined, now: number = Date.now()): number {
  if (!ts) return 0;
  const t = new Date(ts).getTime();
  if (Number.isNaN(t)) return 0;
  return Math.max(0, (now - t) / 3600000);
}

export function initials(name: string | null | undefined): string {
  const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function monthLabel(monthStr: string): string {
  const d = new Date(`${monthStr}-01T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return monthStr;
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
}

export function currentMonthUTC(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7);
}

export function todayUTC(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export function firstOfMonthUTC(monthStr: string = currentMonthUTC()): string {
  return `${monthStr}-01`;
}

export function csvEscape(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function downloadCsv(filename: string, rows: unknown[][]): void {
  const csv = rows.map((row) => row.map(csvEscape).join(',')).join('\r\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function batteryTone(battery: number | null | undefined): 'lime' | 'amber' | 'coral' | 'muted' {
  if (battery === null || battery === undefined) return 'muted';
  if (battery <= 20) return 'coral';
  if (battery <= 45) return 'amber';
  return 'lime';
}

export function alertReasonMeta(reason: string): { label: string; tone: 'coral' | 'amber' | 'violet' } {
  switch (reason) {
    case 'OUT_OF_GEOFENCE':
      return { label: 'Outside geofence', tone: 'coral' };
    case 'MOCKED_LOCATION':
      return { label: 'Mocked GPS', tone: 'violet' };
    case 'LOW_GPS_ACCURACY':
      return { label: 'Low GPS accuracy', tone: 'amber' };
    default:
      return { label: reason, tone: 'amber' };
  }
}
