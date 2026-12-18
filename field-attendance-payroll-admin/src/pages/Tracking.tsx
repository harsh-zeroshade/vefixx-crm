import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  BatteryLow,
  BatteryMedium,
  Crosshair,
  FlaskConical,
  LocateFixed,
  MapPin,
  Play,
  Radar,
  RefreshCw,
  Route,
  ShieldAlert,
  Signal,
  Wifi,
} from 'lucide-react';
import { MapLegend, TrackingMap, type MapTheme } from '../components/MapView';
import { Avatar, Badge, EmptyState, ErrorBanner, PageHeader, Skeleton, Spinner, useToast } from '../components/ui';
import { endpoints, errorMessage } from '../lib/api';
import { batteryTone, fmtMeters, fmtTimeUTC, timeAgo } from '../lib/format';
import { haversineMeters } from '../lib/geo';
import supabase from '../lib/supabase';
import type { LiveStaff, SimulateResult, Site } from '../lib/types';

interface SimBanner {
  tone: 'ok' | 'warn' | 'error';
  title: string;
  detail: string;
}

function BatteryIcon({ level }: { level: number | null }) {
  if (level === null) return <BatteryLow className="h-4 w-4 text-[#546A85]" />;
  if (level <= 20) return <BatteryLow className="h-4 w-4 text-[#F87171]" />;
  if (level <= 45) return <BatteryMedium className="h-4 w-4 text-[#FBBF24]" />;
  return <BatteryCharging className="h-4 w-4 text-[#3B82F6]" />;
}

function describeSimulation(res: SimulateResult): SimBanner {
  const response = (res.response || {}) as Record<string, unknown>;
  if (res.rejected) {
    const code = String(response.error || 'REJECTED');
    if (code === 'OUT_OF_GEOFENCE') {
      return {
        tone: 'warn',
        title: `${res.status_code} OUT_OF_GEOFENCE`,
        detail: `Rejected: ${fmtMeters(Number(response.distance_meters))} from site vs ${response.allowed_radius} m allowed. Alert logged.`,
      };
    }
    if (code === 'MOCKED_LOCATION') {
      return {
        tone: 'warn',
        title: `${res.status_code} MOCKED_LOCATION`,
        detail: 'Rejected: mocked GPS flag detected. Alert logged.',
      };
    }
    if (code === 'GPS_ACCURACY_TOO_LOW') {
      return {
        tone: 'warn',
        title: `${res.status_code} GPS_ACCURACY_TOO_LOW`,
        detail: `Rejected: accuracy ${response.gps_accuracy} m exceeds the ${response.max_allowed} m ceiling. Alert logged.`,
      };
    }
    return { tone: 'warn', title: `${res.status_code} ${code}`, detail: String(response.message || 'Rejected by geofence validation.') };
  }
  if (res.ping) {
    return {
      tone: 'ok',
      title: 'Location ping stored',
      detail: `${fmtMeters(res.distance_meters)} from site (${res.outside_geofence ? 'outside' : 'inside'} ${res.allowed_radius} m radius) · battery ${res.ping.battery ?? '—'}%`,
    };
  }
  return { tone: 'ok', title: 'Simulation complete', detail: 'Request accepted.' };
}

export default function Tracking() {
  const { push } = useToast();
  const [staff, setStaff] = useState<LiveStaff[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [theme, setTheme] = useState<MapTheme>('dark');
  const [flyTo, setFlyTo] = useState<{ lat: number; lng: number; zoom?: number; key: number } | null>(null);
  const [fitKey, setFitKey] = useState(0);
  const [simUserId, setSimUserId] = useState<number | null>(null);
  const [simBusy, setSimBusy] = useState<string | null>(null);
  const [simBanner, setSimBanner] = useState<SimBanner | null>(null);
  const [pushConnected, setPushConnected] = useState(false);
  const [, setTick] = useState(0);
  const firstLoad = useRef(true);

  const load = useCallback(async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const [live, sitesRes] = await Promise.all([endpoints.liveLocations(), endpoints.listSites()]);
      setStaff(live.active);
      setSites(sitesRes.sites);
      setLastUpdated(new Date());
      setError(null);
      if (firstLoad.current) {
        firstLoad.current = false;
        setFitKey((k) => k + 1);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(true);
    const poll = window.setInterval(() => load(true), 6000);
    const tick = window.setInterval(() => setTick((t) => t + 1), 15000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(tick);
    };
  }, [load]);

  // Optional Supabase Realtime push: merge incoming pings instantly (polling remains the safety net).
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const channel = client
      .channel('geopulse-live-pings')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'location_pings' },
        (payload) => {
          const ping = payload.new as {
            id: number;
            attendance_log_id: number | null;
            lat: number;
            lng: number;
            battery: number | null;
            accuracy: number | null;
            recorded_at: string;
          };
          setPushConnected(true);
          setStaff((prev) =>
            prev.map((person) => {
              if (person.attendance_id !== ping.attendance_log_id) return person;
              if (person.route.some((r) => r.kind === 'ping' && r.recorded_at === ping.recorded_at && r.lat === Number(ping.lat))) {
                return person;
              }
              const lat = Number(ping.lat);
              const lng = Number(ping.lng);
              const distance =
                person.site_latitude !== null && person.site_longitude !== null
                  ? Math.round(haversineMeters(lat, lng, person.site_latitude, person.site_longitude) * 10) / 10
                  : null;
              return {
                ...person,
                route: [
                  ...person.route,
                  { lat, lng, battery: ping.battery, recorded_at: ping.recorded_at, kind: 'ping' },
                ],
                last_ping: { lat, lng, battery: ping.battery, accuracy: ping.accuracy, recorded_at: ping.recorded_at },
                latest_position: { lat, lng },
                distance_from_site_meters: distance,
                outside_geofence:
                  distance !== null && person.allowed_radius_meters !== null ? distance > person.allowed_radius_meters : false,
                ping_count: person.ping_count + 1,
              };
            })
          );
        }
      )
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, []);

  const activeSimUser = useMemo(() => {
    const id = simUserId ?? selectedUserId ?? staff[0]?.user_id ?? null;
    return staff.find((s) => s.user_id === id) || null;
  }, [simUserId, selectedUserId, staff]);

  const focusStaff = (person: LiveStaff) => {
    setSelectedUserId(person.user_id);
    setFlyTo({ lat: person.latest_position.lat, lng: person.latest_position.lng, zoom: 16, key: Date.now() });
  };

  const runSimulation = async (mode: string) => {
    if (!activeSimUser) return;
    setSimBusy(mode);
    setSimBanner(null);
    try {
      const res = await endpoints.simulatePing(activeSimUser.user_id, mode);
      const banner = describeSimulation(res);
      setSimBanner(banner);
      push({ tone: banner.tone === 'ok' ? 'success' : 'info', title: banner.title, message: banner.detail });
      await load(true);
    } catch (err) {
      const banner: SimBanner = { tone: 'error', title: 'Simulation failed', detail: errorMessage(err) };
      setSimBanner(banner);
      push({ tone: 'error', title: banner.title, message: banner.detail });
    } finally {
      setSimBusy(null);
    }
  };

  const outsideCount = staff.filter((s) => s.outside_geofence).length;

  return (
    <div>
      <PageHeader
        eyebrow="Realtime"
        title="Live field tracking"
        subtitle="JWT-authenticated location pings from punched-in staff, plotted on OpenStreetMap with each shift's travel route."
        actions={
          <>
            <span className="hidden items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[11px] text-[#A8BDD4] sm:inline-flex">
              <Wifi className="h-3.5 w-3.5 text-[#38BDF8]" />
              {pushConnected ? 'Realtime push + 6s polling' : 'Auto-refresh every 6s'}
            </span>
            <button type="button" className="btn btn-primary" onClick={() => load()} disabled={refreshing}>
              {refreshing ? <Spinner /> : <RefreshCw className="h-4 w-4" />}
              Refresh
            </button>
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {loading ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
          <div className="panel h-[560px] p-5">
            <Skeleton className="h-full w-full" />
          </div>
          <div className="space-y-4">
            <div className="panel h-[300px] p-5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-4 h-20 w-full" />
              <Skeleton className="mt-3 h-20 w-full" />
            </div>
            <div className="panel h-[220px] p-5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="mt-4 h-10 w-full" />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_390px]">
          {/* Map */}
          <div className="panel overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
              <div>
                <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Tracking map</h2>
                <p className="mt-0.5 text-xs text-[#8AA3C0]">
                  <span className="text-[#38BDF8]">{staff.length} on shift</span>
                  {outsideCount > 0 && (
                    <>
                      {' · '}
                      <span className="text-[#ffb3b3]">{outsideCount} outside geofence</span>
                    </>
                  )}
                  {lastUpdated && <span className="text-[#546A85]"> · synced {lastUpdated.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })} IST</span>}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <MapLegend theme={theme} onThemeChange={setTheme} />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setFlyTo(null);
                    setFitKey((k) => k + 1);
                  }}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  Fit all
                </button>
              </div>
            </div>

            <div className="relative h-[440px] border-t border-white/[0.06] sm:h-[540px] xl:h-[calc(100vh-232px)] xl:min-h-[560px]">
              <TrackingMap
                staff={staff}
                sites={sites}
                theme={theme}
                selectedUserId={selectedUserId}
                onSelect={(id) => setSelectedUserId(id)}
                flyTo={flyTo}
                fitKey={fitKey}
              />

              {staff.length === 0 && (
                <div className="pointer-events-none absolute inset-0 z-[600] grid place-items-center bg-[#030810]/50 p-6">
                  <div className="panel max-w-sm px-6 py-5 text-center">
                    <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-2xl border border-[#38BDF8]/25 bg-[#38BDF8]/10 text-[#38BDF8]">
                      <Radar className="h-5 w-5" />
                    </div>
                    <div className="font-display text-base font-semibold text-[#F0F5FF]">No active field staff</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#8AA3C0]">
                      Tracking activates as soon as an employee punches in inside a geofence. Pings are accepted only while a
                      shift is open.
                    </p>
                  </div>
                </div>
              )}

              <div className="pointer-events-none absolute bottom-3 left-3 z-[500] flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-[#060D1A]/88 px-3 py-2 text-[11px] text-[#A8BDD4] backdrop-blur">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border-2 border-[#3B82F6] bg-[#3B82F6]/30" /> Inside geofence
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full border-2 border-[#F87171] bg-[#F87171]/30" /> Outside geofence
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-0.5 w-4 rounded bg-[#38BDF8]" /> Daily route
                </span>
              </div>
            </div>
          </div>

          {/* Side panel */}
          <div className="flex min-w-0 flex-col gap-4">
            <div className="panel flex min-h-0 flex-col p-4">
              <div className="flex items-center justify-between gap-3 px-1 pb-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F0F5FF]">Active field staff</h2>
                  <p className="mt-0.5 text-xs text-[#8AA3C0]">Punched in right now</p>
                </div>
                <Badge tone={staff.length ? 'cyan' : 'muted'}>
                  <Signal className="h-3 w-3" />
                  {staff.length} live
                </Badge>
              </div>

              <div className="scroll-thin -mx-1 max-h-[430px] space-y-2.5 overflow-y-auto px-1">
                {staff.length === 0 ? (
                  <EmptyState
                    icon={<LocateFixed className="h-5 w-5" />}
                    title="Nobody on the clock"
                    message="Active employees and their latest pings will be listed here."
                    className="py-8"
                  />
                ) : (
                  staff.map((person) => {
                    const selected = person.user_id === selectedUserId;
                    const battery = person.last_ping?.battery ?? null;
                    const tone = batteryTone(battery);
                    const batteryColor = tone === 'coral' ? 'bg-[#F87171]' : tone === 'amber' ? 'bg-[#FBBF24]' : 'bg-[#3B82F6]';
                    return (
                      <div
                        key={person.user_id}
                        role="button"
                        tabIndex={0}
                        onClick={() => focusStaff(person)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') focusStaff(person);
                        }}
                        className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                          selected
                            ? 'border-[#3B82F6]/45 bg-[#3B82F6]/[0.06]'
                            : 'border-white/[0.07] bg-white/[0.02] hover:border-white/15'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <Avatar name={person.full_name} size="md" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="truncate text-sm font-semibold text-[#F0F5FF]">{person.full_name}</div>
                              <Badge tone={person.outside_geofence ? 'coral' : 'lime'}>
                                {person.outside_geofence ? 'Outside zone' : 'Inside zone'}
                              </Badge>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[#8AA3C0]">
                              <MapPin className="h-3 w-3 shrink-0" />
                              <span className="truncate">{person.site_name}</span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                          <div className="panel-inset px-2.5 py-2">
                            <div className="text-[10px] uppercase tracking-[0.12em] text-[#546A85]">Distance</div>
                            <div className="mono mt-0.5 text-sm text-[#F0F5FF]">
                              {fmtMeters(person.distance_from_site_meters)}
                              <span className="ml-1 text-[10px] text-[#546A85]">/ {person.allowed_radius_meters} m</span>
                            </div>
                          </div>
                          <div className="panel-inset px-2.5 py-2">
                            <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-[#546A85]">
                              <span>Battery</span>
                              <BatteryIcon level={battery} />
                            </div>
                            <div className="mt-1 flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                                <div className={`h-full rounded-full ${batteryColor}`} style={{ width: `${battery ?? 0}%` }} />
                              </div>
                              <span className="mono text-xs text-[#F0F5FF]">{battery === null ? '—' : `${battery}%`}</span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[#8AA3C0]">
                          <span className="inline-flex items-center gap-1.5">
                            <Signal className="h-3 w-3 text-[#38BDF8]" />
                            Last ping {person.last_ping ? timeAgo(person.last_ping.recorded_at) : 'pending'}
                            {person.last_ping && (
                              <span className="mono text-[#546A85]">· {fmtTimeUTC(person.last_ping.recorded_at)}</span>
                            )}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[#546A85]">
                            <Route className="h-3 w-3" />
                            {person.ping_count}
                          </span>
                        </div>

                        <button
                          type="button"
                          className="btn btn-ghost btn-sm mt-3 w-full"
                          onClick={(e) => {
                            e.stopPropagation();
                            focusStaff(person);
                          }}
                        >
                          <LocateFixed className="h-3.5 w-3.5" />
                          Locate on map
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Device simulator */}
            <div className="panel p-4">
              <div className="flex items-start gap-3 px-1">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-violet-glow/25 bg-violet-glow/10 text-[#A78BFA]">
                  <FlaskConical className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-semibold text-[#F0F5FF]">Field device simulator</h3>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#8AA3C0]">
                    QA tool: writes real <span className="mono">location_pings</span> and runs the real geofence validation
                    for the selected employee.
                  </p>
                </div>
              </div>

              {staff.length === 0 ? (
                <div className="panel-inset mt-3 px-3 py-3 text-[11px] leading-relaxed text-[#546A85]">
                  Simulations need at least one employee with an active punch-in.
                </div>
              ) : (
                <>
                  <div className="mt-3">
                    <label className="label" htmlFor="sim-employee">
                      Simulated device
                    </label>
                    <select
                      id="sim-employee"
                      className="field"
                      value={activeSimUser?.user_id ?? ''}
                      onChange={(e) => {
                        setSimUserId(Number(e.target.value));
                        setSimBanner(null);
                      }}
                    >
                      {staff.map((person) => (
                        <option key={person.user_id} value={person.user_id}>
                          {person.full_name} · {person.site_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={Boolean(simBusy)}
                      onClick={() => runSimulation('inside')}
                    >
                      {simBusy === 'inside' ? <Spinner className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 text-[#3B82F6]" />}
                      Ping inside zone
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={Boolean(simBusy)}
                      onClick={() => runSimulation('outside')}
                    >
                      {simBusy === 'outside' ? <Spinner className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 text-[#F87171]" />}
                      Ping outside zone
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={Boolean(simBusy)}
                      onClick={() => runSimulation('attempt_outside')}
                    >
                      {simBusy === 'attempt_outside' ? <Spinner className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5 text-[#F87171]" />}
                      Punch attempt outside
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={Boolean(simBusy)}
                      onClick={() => runSimulation('attempt_mocked')}
                    >
                      {simBusy === 'attempt_mocked' ? <Spinner className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5 text-[#A78BFA]" />}
                      Mock GPS attempt
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm col-span-2"
                      disabled={Boolean(simBusy)}
                      onClick={() => runSimulation('attempt_low_accuracy')}
                    >
                      {simBusy === 'attempt_low_accuracy' ? (
                        <Spinner className="h-3.5 w-3.5" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5 text-[#FBBF24]" />
                      )}
                      Punch attempt with poor GPS accuracy
                    </button>
                  </div>

                  {simBanner && (
                    <div
                      className={`mt-3 rounded-xl border px-3.5 py-3 text-[12px] leading-relaxed ${
                        simBanner.tone === 'ok'
                          ? 'border-[#3B82F6]/30 bg-[#3B82F6]/[0.07] text-[#C8D8EC]'
                          : simBanner.tone === 'warn'
                            ? 'border-[#FBBF24]/30 bg-[#FBBF24]/[0.07] text-[#C8D8EC]'
                            : 'border-[#F87171]/30 bg-[#F87171]/[0.08] text-[#ffb3b3]'
                      }`}
                    >
                      <div className="mono text-[12px] font-semibold text-[#F0F5FF]">{simBanner.title}</div>
                      <div className="mt-0.5">{simBanner.detail}</div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
