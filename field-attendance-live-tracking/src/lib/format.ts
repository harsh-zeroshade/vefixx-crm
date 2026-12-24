/**
 * Formatting utilities — all currency in Indian Rupees (₹).
 */

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatAccuracy(accuracy: number | null): string {
  if (accuracy === null) return '—';
  return `±${Math.round(accuracy)} m`;
}

export function formatDuration(totalSecs: number): string {
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatHours(hours: number): string {
  return `${hours.toFixed(2)} h`;
}

/** Format as Indian Rupees e.g. ₹1,234.50 */
export function formatCurrency(amount: number): string {
  if (!isFinite(amount)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

/** Compact Indian Rupees: drops paise above ₹1,000 */
export function formatCurrencyCompact(amount: number): string {
  if (!isFinite(amount)) return '₹0';
  if (amount >= 1_00_000) {
    return `₹${(amount / 1_00_000).toFixed(2)} L`;
  }
  if (amount >= 1_000) {
    return `₹${(amount / 1_000).toFixed(2)} K`;
  }
  return formatCurrency(amount);
}

export function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
}

export function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function formatRelativeAgo(timestamp: number): string {
  const diff = Math.floor((Date.now() - timestamp) / 1000);
  if (diff < 5) return 'just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

/** Minutes since midnight in IST (UTC+5:30). */
export function istMinutesOfDay(date: Date = new Date()): number {
  return (date.getUTCHours() * 60 + date.getUTCMinutes() + 330) % 1440;
}

/** True during the daily 1:45 PM – 2:30 PM IST lunch break (outside zone allowed). */
export function isLunchBreak(date: Date = new Date()): boolean {
  const m = istMinutesOfDay(date);
  return m >= 13 * 60 + 45 && m < 14 * 60 + 30;
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
