import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  Camera,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clock,
  Filter,
  MapPin,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import SelfieModal, { type SelfieMetaItem } from '../components/SelfieModal';
import {
  Avatar,
  Badge,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  Skeleton,
  Spinner,
  useToast,
} from '../components/ui';
import { endpoints, errorMessage } from '../lib/api';
import {
  elapsedHoursSince,
  firstOfMonthUTC,
  fmtCurrency,
  fmtDateTimeUTC,
  fmtHours,
  fmtMeters,
  fmtShortDateUTC,
  fmtTimeUTC,
  todayUTC,
} from '../lib/format';
import type { AttendanceLog, Site, User } from '../lib/types';

const PAGE_SIZE = 10;

interface Filters {
  from: string;
  to: string;
  employee_id: string;
  site_id: string;
  status: string;
}

function defaultFilters(): Filters {
  return {
    from: firstOfMonthUTC(),
    to: todayUTC(),
    employee_id: '',
    site_id: '',
    status: '',
  };
}

function DistanceChip({ distance, radius }: { distance: number | null; radius: number | null | undefined }) {
  if (distance === null || distance === undefined) return <span className="mono text-[11px] text-[#8AA3C0]">—</span>;
  const inside = radius === null || radius === undefined ? true : distance <= radius;
  return (
    <span
      className={`mono inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
        inside ? 'bg-[#3B82F6]/10 text-[#3B82F6]' : 'bg-[#F87171]/10 text-[#F87171]'
      }`}
      title={radius ? `Distance from site pin · allowed radius ${radius} m` : 'Distance from site pin'}
    >
      <MapPin className="h-2.5 w-2.5" />
      {fmtMeters(distance)}
    </span>
  );
}

function SelfieThumb({
  url,
  label,
  onClick,
}: {
  url: string | null;
  label: string;
  onClick: () => void;
}) {
  if (!url) {
    return (
      <div className="grid h-[52px] w-[42px] shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-[#8AA3C0]">
        <Camera className="h-4 w-4" />
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative h-[52px] w-[42px] shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#030810] transition hover:border-[#3B82F6]/50"
      aria-label={`View ${label} selfie`}
      title="View watermarked selfie"
    >
      <img src={url} alt={label} className="h-full w-full object-cover transition group-hover:scale-105" loading="lazy" />
      <span className="absolute inset-x-0 bottom-0 bg-[#030810]/80 py-0.5 text-center text-[8px] font-semibold uppercase tracking-wider text-[#3B82F6]">
        view
      </span>
    </button>
  );
}

export default function Attendance() {
  const { push } = useToast();
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [selfie, setSelfie] = useState<{ url: string | null; title: string; subtitle: string; meta: SelfieMetaItem[] } | null>(null);
  const [editLog, setEditLog] = useState<AttendanceLog | null>(null);
  const [breakInput, setBreakInput] = useState('0.5');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingBreak, setSavingBreak] = useState(false);
  const [deleteLog, setDeleteLog] = useState<AttendanceLog | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [, setTick] = useState(0);

  const loadLogs = useCallback(async (silent = false, f: Filters = filters) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await endpoints.attendanceLogs({
        from: f.from || undefined,
        to: f.to || undefined,
        employee_id: f.employee_id || undefined,
        site_id: f.site_id || undefined,
        status: f.status || undefined,
        limit: 400,
      });
      setLogs(res.logs);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filters]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([endpoints.listEmployees(), endpoints.listSites()])
      .then(([empRes, siteRes]) => {
        if (cancelled) return;
        setEmployees(empRes.employees);
        setSites(siteRes.sites);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setLoading(true);
    setPage(1);
    loadLogs(false, filters);
  }, [filters, loadLogs]);

  useEffect(() => {
    const t = window.setInterval(() => setTick((x) => x + 1), 30000);
    return () => window.clearInterval(t);
  }, []);

  // Auto-refresh attendance logs every 15s so new punches appear without a manual reload.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void loadLogs(true, filters);
    }, 15000);
    return () => window.clearInterval(t);
  }, [filters, loadLogs]);

  const updateFilter = (key: keyof Filters, value: string) => setFilters((prev) => ({ ...prev, [key]: value }));
  const resetFilters = () => setFilters(defaultFilters());

  const summary = useMemo(() => {
    const completed = logs.filter((l) => l.status === 'COMPLETED');
    return {
      total: logs.length,
      completed: completed.length,
      active: logs.filter((l) => l.status === 'PUNCHED_IN').length,
      netHours: completed.reduce((s, l) => s + (Number(l.net_working_hours) || 0), 0),
      earned: completed.reduce((s, l) => s + (Number(l.daily_earned_salary) || 0), 0),
    };
  }, [logs]);

  const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedLogs = logs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const openSelfie = (log: AttendanceLog, kind: 'in' | 'out') => {
    const isIn = kind === 'in';
    const url = isIn ? log.punch_in_selfie_url : log.punch_out_selfie_url;
    const ts = isIn ? log.punch_in_time : log.punch_out_time;
    const lat = isIn ? log.punch_in_lat : log.punch_out_lat;
    const lng = isIn ? log.punch_in_lng : log.punch_out_lng;
    const distance = isIn ? log.punch_in_distance_meters : log.punch_out_distance_meters;
    const accuracy = isIn ? log.punch_in_accuracy : log.punch_out_accuracy;
    const meta: SelfieMetaItem[] = [
      { label: 'Employee', value: `${log.employee_name}${log.employee_code ? ` · ${log.employee_code}` : ''}` },
      { label: 'Site', value: log.site_name || '—' },
      { label: 'Event', value: isIn ? 'Punch-in' : 'Punch-out' },
      { label: 'Timestamp', value: fmtDateTimeUTC(ts) },
      { label: 'Coordinates', value: lat !== null && lng !== null ? `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)}` : '—' },
      { label: 'GPS accuracy', value: accuracy !== null ? `${Number(accuracy).toFixed(1)} m` : '—' },
      {
        label: 'Distance from site',
        value: `${fmtMeters(distance)}${log.site_allowed_radius ? ` / ${log.site_allowed_radius} m allowed` : ''}`,
      },
    ];
    setSelfie({
      url,
      title: `${isIn ? 'Punch-in' : 'Punch-out'} selfie`,
      subtitle: `${log.employee_name} · ${fmtShortDateUTC(log.work_date)}`,
      meta,
    });
  };

  const openEdit = (log: AttendanceLog) => {
    setEditLog(log);
    setBreakInput(String(Number(log.break_hours) || 0));
    setEditError(null);
  };

  const saveBreak = async () => {
    if (!editLog) return;
    const value = Number(breakInput);
    if (!Number.isFinite(value) || value < 0 || value > 12) {
      setEditError('Break hours must be a number between 0 and 12.');
      return;
    }
    setSavingBreak(true);
    setEditError(null);
    try {
      const res = await endpoints.updateAttendanceLog({ id: editLog.id, break_hours: value });
      setLogs((prev) => prev.map((l) => (l.id === res.log.id ? res.log : l)));
      push({
        tone: 'success',
        title: 'Break hours updated',
        message:
          res.log.status === 'COMPLETED'
            ? `Net ${fmtHours(res.log.net_working_hours)} · earned ${fmtCurrency(res.log.daily_earned_salary)} recalculated.`
            : 'Saved. It will be applied when the shift is punched out.',
      });
      setEditLog(null);
    } catch (err) {
      setEditError(errorMessage(err));
    } finally {
      setSavingBreak(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteLog) return;
    setDeleting(true);
    try {
      await endpoints.deleteAttendanceLog(deleteLog.id);
      push({ tone: 'success', title: 'Attendance log deleted', message: `${deleteLog.employee_name} · ${fmtShortDateUTC(deleteLog.work_date)}` });
      setDeleteLog(null);
      await loadLogs(true);
    } catch (err) {
      push({ tone: 'error', title: 'Delete failed', message: errorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  const activeFilterCount = [filters.employee_id, filters.site_id, filters.status].filter(Boolean).length;

  return (
    <div>
      <PageHeader
        eyebrow="Audit"
        title="Attendance audit"
        subtitle="Every punch with its watermarked selfie, exact distance from the site pin, working hours and earned salary."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => loadLogs()} disabled={refreshing}>
            {refreshing ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
            Refresh
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => loadLogs()} />}

      {/* Filters */}
      <div className="panel mb-5 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8AA3C0]">
            <Filter className="h-3.5 w-3.5 text-[#3B82F6]" />
            Filters
            {activeFilterCount > 0 && <Badge tone="lime">{activeFilterCount} active</Badge>}
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="label" htmlFor="filter-from">
              From date
            </label>
            <input
              id="filter-from"
              type="date"
              className="field mono"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(e) => updateFilter('from', e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="filter-to">
              To date
            </label>
            <input
              id="filter-to"
              type="date"
              className="field mono"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(e) => updateFilter('to', e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="filter-employee">
              Employee
            </label>
            <select
              id="filter-employee"
              className="field"
              value={filters.employee_id}
              onChange={(e) => updateFilter('employee_id', e.target.value)}
            >
              <option value="">All employees</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="filter-site">
              Site
            </label>
            <select id="filter-site" className="field" value={filters.site_id} onChange={(e) => updateFilter('site_id', e.target.value)}>
              <option value="">All sites</option>
              {sites.map((site) => (
                <option key={site.id} value={site.id}>
                  {site.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="filter-status">
              Status
            </label>
            <select id="filter-status" className="field" value={filters.status} onChange={(e) => updateFilter('status', e.target.value)}>
              <option value="">Any status</option>
              <option value="COMPLETED">Completed</option>
              <option value="PUNCHED_IN">On shift</option>
              <option value="ABSENT">Absent</option>
            </select>
          </div>
        </div>
      </div>

      {/* Summary strip */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="panel-inset flex items-center gap-3 p-4">
          <div className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-[#A8BDD4]">
            <Search className="h-[18px] w-[18px]" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8AA3C0]">Records</div>
            <div className="font-display text-xl font-semibold text-[#F0F5FF]">{summary.total}</div>
          </div>
        </div>
        <div className="panel-inset flex items-center gap-3 p-4">
          <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#38BDF8]/25 bg-[#38BDF8]/10 text-[#38BDF8]">
            <CircleDot className="h-[18px] w-[18px]" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8AA3C0]">On shift / done</div>
            <div className="font-display text-xl font-semibold text-[#F0F5FF]">
              {summary.active} <span className="text-[#8AA3C0]">/</span> {summary.completed}
            </div>
          </div>
        </div>
        <div className="panel-inset flex items-center gap-3 p-4">
          <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
            <Clock className="h-[18px] w-[18px]" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8AA3C0]">Net hours (completed)</div>
            <div className="font-display text-xl font-semibold text-[#F0F5FF]">{summary.netHours.toFixed(2)} h</div>
          </div>
        </div>
        <div className="panel-inset flex items-center gap-3 p-4">
          <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#FBBF24]/25 bg-[#FBBF24]/10 text-[#FBBF24]">
            <Wallet className="h-[18px] w-[18px]" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8AA3C0]">Earned (completed)</div>
            <div className="font-display text-xl font-semibold text-[#F0F5FF]">{fmtCurrency(summary.earned)}</div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="panel overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-4 w-40" />
                <Skeleton className="hidden h-4 w-32 sm:block" />
                <Skeleton className="ml-auto h-4 w-24" />
              </div>
            ))}
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={<CalendarRange className="h-5 w-5" />}
            title="No attendance records match these filters"
            message="Try widening the date range or clearing the employee, site and status filters."
            action={
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" />
                Reset filters
              </button>
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto scroll-thin md:block">
              <table className="table-base min-w-[1120px]">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Site</th>
                    <th>Work date</th>
                    <th>Punch in</th>
                    <th>Punch out</th>
                    <th>Break</th>
                    <th>Net hours</th>
                    <th>Earned</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedLogs.map((log) => {
                    const active = log.status === 'PUNCHED_IN';
                    const absent = log.status === 'ABSENT';
                    const liveHours = active && log.punch_in_time ? elapsedHoursSince(log.punch_in_time) : Number(log.net_working_hours) || 0;
                    return (
                      <tr key={log.id}>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <Avatar name={log.employee_name || '?'} size="sm" />
                            <div className="min-w-0">
                              <div className="truncate text-sm font-medium text-[#F0F5FF]">{log.employee_name}</div>
                              <div className="mono text-[11px] text-[#8AA3C0]">{log.employee_code || '—'}</div>
                            </div>
                          </div>
                        </td>
                        <td className="max-w-[160px]">
                          <div className="truncate text-[#A8BDD4]">{log.site_name}</div>
                          {log.site_allowed_radius ? (
                            <div className="mono text-[11px] text-[#8AA3C0]">radius {log.site_allowed_radius} m</div>
                          ) : null}
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="mono text-[#C8D8EC]">{String(log.work_date).slice(0, 10)}</div>
                          <div className="text-[11px] text-[#8AA3C0]">{fmtShortDateUTC(log.work_date)}</div>
                        </td>
                        <td>
                          {absent ? (
                            <span className="text-xs font-medium text-[#F87171]">Not punched in</span>
                          ) : (
                            <div className="flex items-center gap-2.5">
                              <SelfieThumb url={log.punch_in_selfie_url} label="punch-in" onClick={() => openSelfie(log, 'in')} />
                              <div>
                                <div className="mono text-sm text-[#F0F5FF]">{fmtTimeUTC(log.punch_in_time)}</div>
                                <div className="mt-1 flex items-center gap-1.5">
                                  <DistanceChip distance={log.punch_in_distance_meters} radius={log.site_allowed_radius} />
                                  {log.punch_in_accuracy !== null && (
                                    <span className="mono text-[10px] text-[#8AA3C0]">±{Number(log.punch_in_accuracy).toFixed(0)} m</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </td>
                        <td>
                          {absent ? (
                            <span className="text-xs text-[#8AA3C0]">—</span>
                          ) : log.punch_out_time ? (
                            <div className="flex items-center gap-2.5">
                              <SelfieThumb url={log.punch_out_selfie_url} label="punch-out" onClick={() => openSelfie(log, 'out')} />
                              <div>
                                <div className="mono text-sm text-[#F0F5FF]">{fmtTimeUTC(log.punch_out_time)}</div>
                                <div className="mt-1 flex items-center gap-1.5">
                                  <DistanceChip distance={log.punch_out_distance_meters} radius={log.site_allowed_radius} />
                                  {log.punch_out_accuracy !== null && (
                                    <span className="mono text-[10px] text-[#8AA3C0]">±{Number(log.punch_out_accuracy).toFixed(0)} m</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2.5">
                              <SelfieThumb url={null} label="punch-out pending" onClick={() => {}} />
                              <span className="text-xs text-[#8AA3C0]">Still on shift</span>
                            </div>
                          )}
                        </td>
                        <td className="mono text-[#A8BDD4]">{absent ? '—' : `${Number(log.break_hours || 0).toFixed(2)} h`}</td>
                        <td>
                          <div className="mono text-sm font-semibold text-[#F0F5FF]">{absent ? '—' : fmtHours(liveHours)}</div>
                          {absent ? null : active ? (
                            <div className="text-[10px] text-[#38BDF8]">live</div>
                          ) : (
                            <div className="mono text-[10px] text-[#8AA3C0]">@ {fmtCurrency(log.hourly_rate)}/h</div>
                          )}
                        </td>
                        <td>
                          {active || absent ? (
                            <span className="text-xs text-[#8AA3C0]">—</span>
                          ) : (
                            <span className="mono text-sm font-semibold text-[#3B82F6]">{fmtCurrency(log.daily_earned_salary)}</span>
                          )}
                        </td>
                        <td>
                          {absent ? (
                            <Badge tone="coral">Absent</Badge>
                          ) : active ? (
                            <Badge tone="cyan">
                              <CircleDot className="h-3 w-3" /> On shift
                            </Badge>
                          ) : (
                            <Badge tone="lime">Completed</Badge>
                          )}
                        </td>
                        <td>
                          {absent ? null : (
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              className="rounded-lg p-2 text-[#8AA3C0] transition hover:bg-white/5 hover:text-[#3B82F6]"
                              onClick={() => openEdit(log)}
                              title="Edit break hours"
                              aria-label="Edit break hours"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              className="rounded-lg p-2 text-[#8AA3C0] transition hover:bg-[#F87171]/10 hover:text-[#F87171]"
                              onClick={() => setDeleteLog(log)}
                              title="Delete attendance log"
                              aria-label="Delete attendance log"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="divide-y divide-white/[0.06] md:hidden">
              {pagedLogs.map((log) => {
                const active = log.status === 'PUNCHED_IN';
                const absent = log.status === 'ABSENT';
                const liveHours = active && log.punch_in_time ? elapsedHoursSince(log.punch_in_time) : Number(log.net_working_hours) || 0;
                return (
                  <div key={log.id} className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={log.employee_name || '?'} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[#F0F5FF]">{log.employee_name}</div>
                          <div className="truncate text-[11px] text-[#8AA3C0]">
                            {log.site_name} · {log.work_date}
                          </div>
                        </div>
                      </div>
                      {absent ? <Badge tone="coral">Absent</Badge> : active ? <Badge tone="cyan">On shift</Badge> : <Badge tone="lime">Completed</Badge>}
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2.5">
                      <div className="panel-inset flex items-center gap-2.5 p-2.5">
                        {absent ? (
                          <div className="text-[11px] font-medium text-[#F87171]">Not punched in</div>
                        ) : (
                        <>
                        <SelfieThumb url={log.punch_in_selfie_url} label="punch-in" onClick={() => openSelfie(log, 'in')} />
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-[0.12em] text-[#8AA3C0]">In</div>
                          <div className="mono text-xs text-[#F0F5FF]">{fmtTimeUTC(log.punch_in_time)}</div>
                          <DistanceChip distance={log.punch_in_distance_meters} radius={log.site_allowed_radius} />
                        </div>
                        </>
                        )}
                      </div>
                      <div className="panel-inset flex items-center gap-2.5 p-2.5">
                        {absent ? (
                          <div className="text-[11px] text-[#8AA3C0]">—</div>
                        ) : log.punch_out_time ? (
                          <>
                            <SelfieThumb url={log.punch_out_selfie_url} label="punch-out" onClick={() => openSelfie(log, 'out')} />
                            <div className="min-w-0">
                              <div className="text-[10px] uppercase tracking-[0.12em] text-[#8AA3C0]">Out</div>
                              <div className="mono text-xs text-[#F0F5FF]">{fmtTimeUTC(log.punch_out_time)}</div>
                              <DistanceChip distance={log.punch_out_distance_meters} radius={log.site_allowed_radius} />
                            </div>
                          </>
                        ) : (
                          <div className="text-[11px] text-[#8AA3C0]">No punch-out yet</div>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#8AA3C0]">
                      <span>
                        Break <span className="mono text-[#C8D8EC]">{Number(log.break_hours || 0).toFixed(2)} h</span>
                      </span>
                      <span>
                        Net <span className="mono text-[#F0F5FF]">{fmtHours(liveHours)}</span>
                      </span>
                      <span>
                        Earned{' '}
                        <span className="mono text-[#3B82F6]">{active || absent ? '—' : fmtCurrency(log.daily_earned_salary)}</span>
                      </span>
                      {!absent && (
                      <span className="ml-auto flex items-center gap-1">
                        <button
                          type="button"
                          className="rounded-lg p-2 text-[#8AA3C0] hover:bg-white/5 hover:text-[#3B82F6]"
                          onClick={() => openEdit(log)}
                          aria-label="Edit break hours"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="rounded-lg p-2 text-[#8AA3C0] hover:bg-[#F87171]/10 hover:text-[#F87171]"
                          onClick={() => setDeleteLog(log)}
                          aria-label="Delete attendance log"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-3 text-xs text-[#8AA3C0] sm:px-5">
              <div>
                Showing <span className="mono text-[#F0F5FF]">{(currentPage - 1) * PAGE_SIZE + 1}</span>–
                <span className="mono text-[#F0F5FF]">{Math.min(currentPage * PAGE_SIZE, logs.length)}</span> of{' '}
                <span className="mono text-[#F0F5FF]">{logs.length}</span> records
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <span className="mono px-1 text-[#A8BDD4]">
                  {currentPage} / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="mt-4 flex items-start gap-2.5 px-1 text-[11px] leading-relaxed text-[#8AA3C0]">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]/70" />
        <span>
          All timestamps are shown in IST. Distance is the Haversine distance between the submitted GPS fix and the site pin;
          punches beyond the allowed radius, with mocked GPS or with accuracy worse than 40 m are rejected before a record is
          created.
        </span>
      </div>

      <SelfieModal
        open={Boolean(selfie)}
        onClose={() => setSelfie(null)}
        url={selfie?.url ?? null}
        title={selfie?.title || 'Selfie'}
        subtitle={selfie?.subtitle}
        meta={selfie?.meta || []}
      />

      {/* Edit break modal */}
      <Modal
        open={Boolean(editLog)}
        onClose={() => setEditLog(null)}
        title="Adjust break hours"
        subtitle={editLog ? `${editLog.employee_name} · ${editLog.work_date}` : undefined}
        maxWidth="max-w-md"
      >
        {editLog && (
          <div>
            <div className="panel-inset grid grid-cols-2 gap-3 p-3.5 text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-[#8AA3C0]">Punch in</div>
                <div className="mono mt-0.5 text-[#F0F5FF]">{fmtTimeUTC(editLog.punch_in_time)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-[#8AA3C0]">Punch out</div>
                <div className="mono mt-0.5 text-[#F0F5FF]">{editLog.punch_out_time ? fmtTimeUTC(editLog.punch_out_time) : 'Still on shift'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-[#8AA3C0]">Net hours</div>
                <div className="mono mt-0.5 text-[#F0F5FF]">{fmtHours(editLog.net_working_hours)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-[0.12em] text-[#8AA3C0]">Earned</div>
                <div className="mono mt-0.5 text-[#3B82F6]">
                  {editLog.status === 'COMPLETED' ? fmtCurrency(editLog.daily_earned_salary) : '—'}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <label className="label" htmlFor="break-hours">
                Break hours
              </label>
              <input
                id="break-hours"
                type="number"
                min={0}
                max={12}
                step={0.25}
                className="field mono"
                value={breakInput}
                onChange={(e) => setBreakInput(e.target.value)}
              />
              <p className="mt-2 text-[11px] leading-relaxed text-[#8AA3C0]">
                net_working_hours = (punch_out − punch_in) − break_hours. Completed shifts are re-priced immediately using
                the employee&apos;s hourly rate.
              </p>
            </div>

            {editError && (
              <div className="mt-3 rounded-xl border border-[#F87171]/30 bg-[#F87171]/[0.08] px-3.5 py-2.5 text-xs text-[#ffb3b3]">
                {editError}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setEditLog(null)} disabled={savingBreak}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={saveBreak} disabled={savingBreak}>
                {savingBreak && <Spinner />}
                Save break hours
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteLog)}
        title="Delete attendance log?"
        message={
          deleteLog
            ? `This permanently removes ${deleteLog.employee_name}'s ${deleteLog.work_date} shift, its location pings and its salary contribution.`
            : ''
        }
        confirmLabel="Delete log"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteLog(null)}
      />
    </div>
  );
}
