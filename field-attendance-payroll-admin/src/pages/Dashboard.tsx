import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowUpRight,
  BellRing,
  CircleDot,
  Clock,
  MapPin,
  Radar,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  UserX,
  Users,
  Wallet,
} from 'lucide-react';
import { Circle, Marker, Popup } from 'react-leaflet';
import { BaseMap, MapLegend, siteMarkerIcon, staffMarkerIcon, type MapTheme } from '../components/MapView';
import { Avatar, Badge, EmptyState, ErrorBanner, Modal, PageHeader, Skeleton, Spinner } from '../components/ui';
import { endpoints, errorMessage } from '../lib/api';
import {
  alertReasonMeta,
  batteryTone,
  elapsedHoursSince,
  fmtCurrency,
  fmtDateUTC,
  fmtHours,
  fmtLongDateUTC,
  fmtMeters,
  fmtTimeUTC,
  initials,
  monthLabel,
  timeAgo,
} from '../lib/format';
import type { DashboardData, GeofenceAlert, InsightsData, InsightItem } from '../lib/types';

const ACCENTS = {
  blue: {
    text: 'text-[#3B82F6]',
    chip: 'border-[#3B82F6]/25 bg-[#3B82F6]/10',
    line: 'from-[#3B82F6]/80',
  },
  cyan: {
    text: 'text-[#38BDF8]',
    chip: 'border-[#38BDF8]/25 bg-[#38BDF8]/10',
    line: 'from-[#38BDF8]/80',
  },
  coral: {
    text: 'text-[#F87171]',
    chip: 'border-[#F87171]/25 bg-[#F87171]/10',
    line: 'from-[#F87171]/80',
  },
  amber: {
    text: 'text-[#FBBF24]',
    chip: 'border-[#FBBF24]/25 bg-[#FBBF24]/10',
    line: 'from-[#FBBF24]/80',
  },
} as const;

function KpiCard({
  label,
  value,
  sub,
  icon,
  accent,
  delay,
  onClick,
}: {
  label: string;
  value: string;
  sub: React.ReactNode;
  icon: React.ReactNode;
  accent: keyof typeof ACCENTS;
  delay: number;
  onClick?: () => void;
}) {
  const a = ACCENTS[accent];
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.35 }}
      onClick={onClick}
      className={`panel group relative overflow-hidden p-5 ${onClick ? 'cursor-pointer transition hover:border-white/15' : ''}`}
    >
      <div className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r ${a.line} via-transparent to-transparent`} />
      <div className="flex items-start justify-between gap-3">
        <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8AA3C0]">{label}</div>
        <div className={`grid h-9 w-9 place-items-center rounded-xl border ${a.chip} ${a.text}`}>{icon}</div>
      </div>
      <div className="mt-3 font-display text-[34px] font-semibold leading-none tracking-tight text-[#F0F5FF]">{value}</div>
      <div className="mt-3 text-xs leading-relaxed text-[#8AA3C0]">{sub}</div>
    </motion.div>
  );
}

function AlertRow({ alert }: { alert: GeofenceAlert }) {
  const meta = alertReasonMeta(alert.reason);
  const toneClass =
    meta.tone === 'coral'
      ? 'bg-[#F87171]/10 text-[#F87171] border-[#F87171]/25'
      : meta.tone === 'violet'
        ? 'bg-violet-glow/10 text-[#A78BFA] border-violet-glow/25'
        : 'bg-[#FBBF24]/10 text-[#FBBF24] border-[#FBBF24]/25';
  return (
    <div className="flex items-start gap-3 py-3">
      <div className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${toneClass}`}>
        <ShieldAlert className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-[#F0F5FF]">{alert.employee_name}</span>
          <Badge tone={meta.tone}>{meta.label}</Badge>
        </div>
        <div className="mt-0.5 text-xs text-[#8AA3C0]">
          {alert.site_name}
          {alert.reason === 'OUT_OF_GEOFENCE' && alert.distance_meters !== null ? (
            <>
              {' · '}
              <span className="mono text-[#C8D8EC]">
                {fmtMeters(alert.distance_meters)} / {alert.allowed_radius} m
              </span>
            </>
          ) : alert.reason === 'LOW_GPS_ACCURACY' && alert.gps_accuracy !== null ? (
            <>
              {' · '}
              <span className="mono text-[#C8D8EC]">accuracy {Math.round(alert.gps_accuracy)} m</span>
            </>
          ) : null}
        </div>
      </div>
      <div className="mono shrink-0 text-right text-[11px] text-[#8AA3C0]">
        <div>{timeAgo(alert.created_at)}</div>
        <div className="text-[#8AA3C0]">{fmtTimeUTC(alert.created_at)}</div>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [theme, setTheme] = useState<MapTheme>('dark');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [allAlerts, setAllAlerts] = useState<GeofenceAlert[] | null>(null);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [insights, setInsights] = useState<InsightsData | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [, setTick] = useState(0);

  const loadInsights = useCallback(async () => {
    try {
      const res = await endpoints.insights();
      setInsights(res);
    } catch {
      // Insights are optional; keep the dashboard working if this call fails.
    } finally {
      setInsightsLoading(false);
    }
  }, []);

  const load = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const res = await endpoints.dashboard();
      setData(res);
      setLastUpdated(new Date());
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(true);
    void loadInsights();
    const poll = window.setInterval(() => load(true), 15000);
    const insightPoll = window.setInterval(() => void loadInsights(), 120000);
    const tick = window.setInterval(() => setTick((t) => t + 1), 30000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(insightPoll);
      window.clearInterval(tick);
    };
  }, [load, loadInsights]);

  const openAlerts = async () => {
    setAlertsOpen(true);
    if (allAlerts) return;
    setAlertsLoading(true);
    try {
      const res = await endpoints.geofenceAlerts(100, 'all');
      setAllAlerts(res.alerts);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setAlertsLoading(false);
    }
  };

  const mapPoints = useMemo(() => {
    if (!data) return [] as [number, number][];
    return [
      ...data.sites_summary.map((s) => [s.latitude, s.longitude] as [number, number]),
      ...data.live_staff.map((s) => [s.lat, s.lng] as [number, number]),
    ];
  }, [data]);

  if (loading) {
    return (
      <div>
        <PageHeader eyebrow="Operations" title="Overview" subtitle="Loading today's field operations…" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="panel p-5">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="mt-4 h-9 w-28" />
              <Skeleton className="mt-4 h-3 w-36" />
            </div>
          ))}
        </div>
        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          <div className="panel h-[420px] p-5 lg:col-span-2">
            <Skeleton className="h-full w-full" />
          </div>
          <div className="panel h-[420px] p-5">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="mt-4 h-16 w-full" />
            <Skeleton className="mt-3 h-16 w-full" />
            <Skeleton className="mt-3 h-16 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div>
        <PageHeader eyebrow="Operations" title="Overview" />
        <ErrorBanner message={error || 'Unable to load the dashboard.'} onRetry={() => load()} />
      </div>
    );
  }

  const { kpis } = data;

  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Overview"
        subtitle={
          <span>
            {fmtLongDateUTC(data.today)} <span className="text-[#8AA3C0]">· IST</span>
            {lastUpdated && (
              <span className="text-[#8AA3C0]"> · updated {lastUpdated.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })} IST</span>
            )}
          </span>
        }
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/tracking')}>
              <Radar className="h-4 w-4" />
              Live tracking
            </button>
            <button type="button" className="btn btn-primary" onClick={() => load()} disabled={refreshing}>
              {refreshing ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
              Refresh
            </button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Total staff"            value={String(kpis.total_staff)}              sub={<>Active across <span style={{color:'#F0F5FF'}}>{kpis.total_sites}</span> geofenced sites</>}                                                                       icon={<Users      className="h-[18px] w-[18px]" />} accent="blue"  delay={0}    onClick={() => navigate('/employees')} />
        <KpiCard label="Punched in now"         value={String(kpis.punched_in_now)}           sub={kpis.active_outside_zone > 0 ? <span style={{color:'#FCA5A5'}}>{kpis.active_outside_zone} outside geofence</span> : <span style={{color:'#86EFAC'}}>All inside geofence</span>} icon={<Activity   className="h-[18px] w-[18px]" />} accent="cyan"  delay={0.05} onClick={() => navigate('/tracking')}  />
        <KpiCard label="Outside-zone alerts"    value={String(kpis.alerts_today)}             sub={<>Rejected punches and outside-zone pings today</>}                                                                                                                                             icon={<ShieldAlert className="h-[18px] w-[18px]" />} accent="coral" delay={0.1}  onClick={openAlerts}                  />
        <KpiCard label="Today's accrued payroll" value={fmtCurrency(kpis.today_accrued_payroll)} sub={<>{kpis.completed_today} completed shift{kpis.completed_today===1?'':'s'} + live accrual <span style={{color: '#8AA3C0'}}>· {monthLabel(data.month)}: {fmtCurrency(kpis.month_earned)}</span></>} icon={<Wallet className="h-[18px] w-[18px]" />} accent="amber" delay={0.15} onClick={() => navigate('/payroll')}   />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <KpiCard label="Late arrivals today" value={String(kpis.late_today)} sub={<>Punch-ins after 10:20 AM IST</>} icon={<Clock className="h-[18px] w-[18px]" />} accent="coral" delay={0.2} />
        <KpiCard label="Overtime today" value={String(kpis.overtime_today)} sub={<>Punch-outs after 7:30 PM IST</>} icon={<Clock className="h-[18px] w-[18px]" />} accent="blue" delay={0.25} />
        <KpiCard
          label={kpis.absent_marked ? 'Absent today' : 'Not punched in yet'}
          value={String(kpis.absent_marked ? kpis.absent_today : kpis.not_punched_today)}
          sub={kpis.absent_marked ? <>No punch-in before 2:00 PM IST — marked absent</> : <>Marked absent automatically after 2:00 PM IST</>}
          icon={<UserX className="h-[18px] w-[18px]" />}
          accent="amber"
          delay={0.3}
          onClick={() => navigate('/attendance')}
        />
      </div>

      {/* Smart insights (rule-based + optional free AI summary) */}
      <div className="panel mt-5 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#8B5CF6]/25 bg-[#8B5CF6]/10 text-[#A78BFA]">
              <Sparkles className="h-[18px] w-[18px]" />
            </span>
            <div>
              <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Smart insights</h2>
              <p className="mt-0.5 text-xs text-[#8AA3C0]">Automatic checks for late patterns, fake GPS, open shifts and pending leave.</p>
            </div>
          </div>
          {insights?.ai_enabled && <Badge tone="violet">AI summary</Badge>}
        </div>

        {insightsLoading ? (
          <div className="mt-4 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ) : !insights || insights.insights.length === 0 ? (
          <div className="mt-4 rounded-xl border border-[#22C55E]/20 bg-[#22C55E]/[0.06] px-4 py-3 text-sm text-[#86EFAC]">
            All clear. No attendance problems found right now.
          </div>
        ) : (
          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            {insights.insights.map((item: InsightItem) => {
              const tone =
                item.level === 'high'
                  ? { dot: '#F87171', border: 'rgba(248,113,113,0.25)', bg: 'rgba(248,113,113,0.06)' }
                  : item.level === 'medium'
                    ? { dot: '#FBBF24', border: 'rgba(251,191,36,0.25)', bg: 'rgba(251,191,36,0.05)' }
                    : { dot: '#38BDF8', border: 'rgba(56,189,248,0.22)', bg: 'rgba(56,189,248,0.05)' };
              return (
                <div key={item.id} className="rounded-xl px-3.5 py-3" style={{ border: `1px solid ${tone.border}`, background: tone.bg }}>
                  <div className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: tone.dot }} />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F0F5FF]">{item.title}</div>
                      <div className="mt-0.5 text-xs leading-relaxed text-[#8AA3C0]">{item.detail}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {insights?.ai_summary && (
          <div className="mt-4 rounded-xl border border-[#8B5CF6]/25 bg-[#8B5CF6]/[0.06] px-4 py-3 text-sm leading-relaxed text-[#C8D8EC] whitespace-pre-line">
            {insights.ai_summary}
          </div>
        )}
      </div>

      {data.upcoming_holidays.length > 0 && (
        <div className="panel mt-5 p-5">
          <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Upcoming holidays</h2>
          <div className="mt-3 space-y-2">
            {data.upcoming_holidays.map((h) => (
              <div key={h.id} className="flex items-center justify-between text-sm">
                <span className="text-[#C8D8EC]">{h.name}{h.is_optional ? ' (Optional)' : ''}</span>
                <span className="mono text-[#8AA3C0]">{h.date}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live map + alerts */}
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <div className="panel overflow-hidden lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Live field map</h2>
              <p className="mt-0.5 text-xs text-[#8AA3C0]">
                {data.live_staff.length} staff on shift · {data.sites_summary.length} geofence sites
              </p>
            </div>
            <div className="flex items-center gap-2">
              <MapLegend theme={theme} onThemeChange={setTheme} />
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/tracking')}>
                Open tracking
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <div className="relative h-[360px] border-t border-white/[0.06]">
            <BaseMap center={[22.5, 82.5]} zoom={5} theme={theme} fitPoints={mapPoints} fitKey={data.today}>
              {data.sites_summary.map((site) => (
                <Circle
                  key={`c-${site.id}`}
                  center={[site.latitude, site.longitude]}
                  radius={site.allowed_radius_meters}
                  pathOptions={{
                    color: '#8b9bb0',
                    weight: 1,
                    opacity: 0.55,
                    fillColor: '#c8f751',
                    fillOpacity: 0.05,
                    dashArray: '3 7',
                  }}
                />
              ))}
              {data.sites_summary.map((site) => (
                <Marker key={`s-${site.id}`} position={[site.latitude, site.longitude]} icon={siteMarkerIcon(false)} interactive={false} />
              ))}
              {data.live_staff.map((person) => (
                <Marker
                  key={`p-${person.user_id}`}
                  position={[person.lat, person.lng]}
                  icon={staffMarkerIcon(initials(person.full_name), person.outside_geofence, false)}
                  eventHandlers={{ click: () => navigate('/tracking') }}
                >
                  <Popup>
                    <div className="min-w-[170px]">
                      <div className="font-display text-[13px] font-semibold text-[#F0F5FF]">{person.full_name}</div>
                      <div className="mt-0.5 text-[11px] text-[#8AA3C0]">{person.site_name}</div>
                      <div className="mono mt-2 text-[11px] text-[#A8BDD4]">
                        {fmtMeters(person.distance_from_site_meters)} from site · battery {person.battery ?? '—'}%
                      </div>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </BaseMap>
            {data.live_staff.length === 0 && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#030810]/45">
                <div className="panel px-5 py-4 text-center">
                  <div className="font-display text-sm font-semibold text-[#F0F5FF]">Nobody is punched in right now</div>
                  <div className="mt-1 text-xs text-[#8AA3C0]">Active staff will appear here as soon as they punch in.</div>
                </div>
              </div>
            )}
            <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#060D1A]/85 px-3 py-2 text-[11px] text-[#A8BDD4] backdrop-blur">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-[#3B82F6] bg-[#3B82F6]/30" /> Inside geofence
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border-2 border-[#F87171] bg-[#F87171]/30" /> Outside geofence
              </span>
            </div>
          </div>
        </div>

        <div className="panel flex flex-col p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Outside-zone alerts</h2>
              <p className="mt-0.5 text-xs text-[#8AA3C0]">Rejected punches and outside-zone pings today</p>
            </div>
            <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#F87171]/25 bg-[#F87171]/10 text-[#F87171]">
              <BellRing className="h-[18px] w-[18px]" />
            </div>
          </div>

          <div className="mt-3 flex-1 divide-y divide-white/[0.06] overflow-y-auto scroll-thin">
            {data.recent_alerts.length === 0 ? (
              <EmptyState
                icon={<ShieldAlert className="h-5 w-5" />}
                title="No alerts today"
                message="Every punch attempt has been inside the geofence with a clean GPS signal."
                className="py-8"
              />
            ) : (
              data.recent_alerts.map((alert) => <AlertRow key={alert.id} alert={alert} />)
            )}
          </div>

          <button type="button" className="btn btn-ghost btn-sm mt-3 w-full" onClick={openAlerts}>
            View all alerts
          </button>
        </div>
      </div>

      {/* Today's activity + site coverage */}
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <div className="panel overflow-hidden lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Latest punch activity</h2>
              <p className="mt-0.5 text-xs text-[#8AA3C0]">Most recent events across all sites today</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate('/attendance')}>
              Attendance audit
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {data.recent_activity.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="No punches recorded today"
              message="Punch-ins and punch-outs will show up here in real time."
            />
          ) : (
            <div className="overflow-x-auto scroll-thin border-t border-white/[0.06]">
              <table className="table-base min-w-[640px]">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Site</th>
                    <th>Punch in</th>
                    <th>Punch out</th>
                    <th>Net hours</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent_activity.map((log) => {
                    const active = log.status === 'PUNCHED_IN';
                    const liveHours = active ? elapsedHoursSince(log.punch_in_time) : Number(log.net_working_hours) || 0;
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
                        <td className="max-w-[180px] truncate text-[#A8BDD4]">{log.site_name}</td>
                        <td className="mono text-[#C8D8EC]">{fmtTimeUTC(log.punch_in_time)}</td>
                        <td className="mono text-[#C8D8EC]">{log.punch_out_time ? fmtTimeUTC(log.punch_out_time) : '—'}</td>
                        <td className="mono text-[#F0F5FF]">{fmtHours(liveHours)}</td>
                        <td>
                          {active ? (
                            <Badge tone="cyan">
                              <CircleDot className="h-3 w-3" /> On shift
                            </Badge>
                          ) : (
                            <Badge tone="lime">Completed</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="panel p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Site coverage</h2>
              <p className="mt-0.5 text-xs text-[#8AA3C0]">Assigned staff and who is on shift</p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => navigate('/sites')}
              aria-label="Manage geofence sites"
            >
              Manage
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {data.sites_summary.map((site) => {
              const pct = site.assigned_count ? Math.round((site.active_count / site.assigned_count) * 100) : 0;
              return (
                <div key={site.id} className="panel-inset p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#F0F5FF]">{site.name}</div>
                      <div className="mono mt-0.5 text-[11px] text-[#8AA3C0]">
                        {site.latitude.toFixed(4)}, {site.longitude.toFixed(4)} · {site.allowed_radius_meters} m
                      </div>
                    </div>
                    <Badge tone={site.active_count > 0 ? 'cyan' : 'muted'}>
                      <MapPin className="h-3 w-3" />
                      {site.active_count}/{site.assigned_count}
                    </Badge>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-glow/70 to-lime-glow transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#8AA3C0]">
                    <span>{site.active_count} on shift now</span>
                    <span>{site.punched_today} punched in today</span>
                  </div>
                </div>
              );
            })}
            {data.sites_summary.length === 0 && (
              <EmptyState icon={<MapPin className="h-5 w-5" />} title="No sites yet" message="Create your first geofence site." />
            )}
          </div>

          <div className="panel-inset mt-4 flex items-center gap-3 p-3.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
              <TrendingUp className="h-[18px] w-[18px]" />
            </div>
            <div className="text-xs leading-relaxed text-[#8AA3C0]">
              <span className="font-semibold text-[#F0F5FF]">{kpis.working_days_in_month} working days</span> in {monthLabel(data.month)} ·{' '}
              <span className="mono text-[#C8D8EC]">{fmtCurrency(kpis.month_earned)}</span> earned so far
            </div>
          </div>
        </div>
      </div>

      {/* All alerts modal */}
      <Modal
        open={alertsOpen}
        onClose={() => setAlertsOpen(false)}
        title="Geofence alerts"
        subtitle="Rejected punch attempts — every rejection is logged with GPS evidence"
        maxWidth="max-w-2xl"
      >
        {alertsLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-[#8AA3C0]">
            <Spinner className="text-[#3B82F6]" /> Loading alerts…
          </div>
        ) : !allAlerts || allAlerts.length === 0 ? (
          <EmptyState icon={<ShieldAlert className="h-5 w-5" />} title="No alerts logged" message="Rejected punch attempts will appear here." />
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {allAlerts.map((alert) => (
              <div key={alert.id} className="flex items-start gap-3 py-3">
                <AlertRow alert={alert} />
                <div className="mono hidden shrink-0 pt-3 text-[11px] text-[#8AA3C0] sm:block">
                  {fmtDateUTC(alert.created_at)}
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
