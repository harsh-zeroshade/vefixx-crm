import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, Crosshair, MapPin, Pencil, Plus, Radio, Save, Trash2, Users, X } from 'lucide-react';
import { MapLegend, SiteOverviewMap, type DraftSite, type MapTheme } from '../components/MapView';
import {
  Avatar,
  Badge,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Skeleton,
  Spinner,
  useToast,
} from '../components/ui';
import { endpoints, errorMessage } from '../lib/api';
import type { Site, User } from '../lib/types';

interface DraftState {
  id: number | null;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  standard_shift_hours: number;
  shift_start_time: string;
  late_after_time: string;
  lunch_start_time: string;
  lunch_end_time: string;
  shift_end_time: string;
  overtime_after_time: string;
  employee_ids: number[];
}

const DEFAULT_CENTER: [number, number] = [22.5, 82.5];
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DEFAULT_SITE_HOURS = {
  shift_start_time: '10:00',
  late_after_time: '10:20',
  lunch_start_time: '13:45',
  lunch_end_time: '14:30',
  shift_end_time: '19:00',
  overtime_after_time: '19:30',
};
const toMinutes = (value: string) => {
  const [h, m] = value.split(':').map(Number);
  return h * 60 + m;
};
const RADIUS_PRESETS = [75, 100, 150, 250, 400];

export default function Sites() {
  const { push } = useToast();
  const [sites, setSites] = useState<Site[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftState | null>(null);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<{ display_name: string; lat: number; lng: number }[]>([]);
  const [placeSearching, setPlaceSearching] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Site | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [theme, setTheme] = useState<MapTheme>('dark');
  const [flyTo, setFlyTo] = useState<{ lat: number; lng: number; zoom?: number; key: number } | null>(null);
  const [fitKey, setFitKey] = useState(0);
  const editorRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async (silent = false) => {
    try {
      const [sitesRes, employeesRes] = await Promise.all([endpoints.listSites(), endpoints.listEmployees()]);
      setSites(sitesRes.sites);
      setEmployees(employeesRes.employees);
      setError(null);
      if (!silent) setFitKey((k) => k + 1);
    } catch (err) {
      if (!silent) setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Auto-refresh sites and staff counts every 20s.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void load(true);
    }, 20000);
    return () => window.clearInterval(t);
  }, [load]);

  const defaultCenter = useMemo<[number, number]>(() => {
    if (!sites.length) return DEFAULT_CENTER;
    const lat = sites.reduce((s, x) => s + x.latitude, 0) / sites.length;
    const lng = sites.reduce((s, x) => s + x.longitude, 0) / sites.length;
    return [lat, lng];
  }, [sites]);

  useEffect(() => {
    setPlaceQuery('');
    setPlaceResults([]);
    setPlaceError(null);
  }, [draft?.id, draft === null]);

  const scrollToEditor = () => {
    window.setTimeout(() => editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
  };

  const startCreate = (latLng?: { lat: number; lng: number }) => {
    const lat = latLng?.lat ?? defaultCenter[0];
    const lng = latLng?.lng ?? defaultCenter[1];
    setDraft({
      id: null,
      name: '',
      address: '',
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      allowed_radius_meters: 150,
      standard_shift_hours: 8,
      ...DEFAULT_SITE_HOURS,
      employee_ids: [],
    });
    setFormError(null);
    setFlyTo({ lat, lng, zoom: 14, key: Date.now() });
    scrollToEditor();
  };

  const startEdit = (site: Site) => {
    setDraft({
      id: site.id,
      name: site.name,
      address: site.address || '',
      latitude: Number(site.latitude),
      longitude: Number(site.longitude),
      allowed_radius_meters: Number(site.allowed_radius_meters),
      standard_shift_hours: Number(site.standard_shift_hours) || 8,
      shift_start_time: site.shift_start_time || DEFAULT_SITE_HOURS.shift_start_time,
      late_after_time: site.late_after_time || DEFAULT_SITE_HOURS.late_after_time,
      lunch_start_time: site.lunch_start_time || DEFAULT_SITE_HOURS.lunch_start_time,
      lunch_end_time: site.lunch_end_time || DEFAULT_SITE_HOURS.lunch_end_time,
      shift_end_time: site.shift_end_time || DEFAULT_SITE_HOURS.shift_end_time,
      overtime_after_time: site.overtime_after_time || DEFAULT_SITE_HOURS.overtime_after_time,
      employee_ids: (site.assigned_employees || []).map((e) => e.id),
    });
    setFormError(null);
    setFlyTo({ lat: site.latitude, lng: site.longitude, zoom: 15, key: Date.now() });
    scrollToEditor();
  };

  const autoFillAddress = (lat: number, lng: number) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return;
    void endpoints
      .reverseGeocode(lat, lng)
      .then((res) => {
        if (res.address) setDraft((d) => (d ? { ...d, address: res.address.slice(0, 200) } : d));
      })
      .catch(() => undefined);
  };

  const handlePick = (lat: number, lng: number) => {
    if (!draft) {
      startCreate({ lat, lng });
      autoFillAddress(lat, lng);
      return;
    }
    setDraft({ ...draft, latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) });
    autoFillAddress(lat, lng);
  };

  const searchPlace = async () => {
    const q = placeQuery.trim();
    if (q.length < 2) {
      setPlaceError('Type at least 2 characters.');
      return;
    }
    setPlaceSearching(true);
    setPlaceError(null);
    setPlaceResults([]);
    try {
      const res = await endpoints.geocodePlace(q);
      if (!res.results.length) setPlaceError('No place found in India. Try a shorter name like area and city, or click the map to pin the exact spot.');
      else setPlaceResults(res.results);
    } catch (err) {
      setPlaceError(errorMessage(err));
    } finally {
      setPlaceSearching(false);
    }
  };

  const pickPlace = (r: { display_name: string; lat: number; lng: number }) => {
    if (!draft) return;
    const lat = Number(r.lat.toFixed(6));
    const lng = Number(r.lng.toFixed(6));
    setDraft({ ...draft, latitude: lat, longitude: lng, address: r.display_name.slice(0, 200) });
    setFlyTo({ lat, lng, zoom: 16, key: Date.now() });
    setPlaceResults([]);
    setPlaceQuery('');
    push({ tone: 'success', title: 'Place selected', message: r.display_name.slice(0, 80) });
  };

  const useMyLocation = () => {
    if (!draft) return;
    if (!('geolocation' in navigator)) {
      setFormError('This browser cannot read your location.');
      return;
    }
    setLocating(true);
    setFormError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setDraft((d) => (d ? { ...d, latitude: lat, longitude: lng } : d));
        setFlyTo({ lat, lng, zoom: 16, key: Date.now() });
        setLocating(false);
        push({ tone: 'success', title: 'Location filled', message: `${lat}, ${lng}` });
        autoFillAddress(lat, lng);
      },
      (err) => {
        setLocating(false);
        setFormError(
          err.code === err.PERMISSION_DENIED
            ? 'Location access was denied. Allow location in your browser and try again.'
            : 'Could not get your location. Check that GPS or location is on and try again.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  };

  const toggleEmployee = (id: number) => {
    if (!draft) return;
    setDraft({
      ...draft,
      employee_ids: draft.employee_ids.includes(id)
        ? draft.employee_ids.filter((x) => x !== id)
        : [...draft.employee_ids, id],
    });
  };

  const validate = (d: DraftState): string | null => {
    if (d.name.trim().length < 2) return 'Site name must be at least 2 characters.';
    if (d.address.trim().length < 3) return 'Address is required.';
    if (!Number.isFinite(d.latitude) || d.latitude < -90 || d.latitude > 90) return 'Latitude must be between -90 and 90.';
    if (!Number.isFinite(d.longitude) || d.longitude < -180 || d.longitude > 180) return 'Longitude must be between -180 and 180.';
    if (d.allowed_radius_meters < 50 || d.allowed_radius_meters > 500) return 'Allowed radius must be between 50 m and 500 m.';
    if (d.standard_shift_hours < 1 || d.standard_shift_hours > 16) return 'Standard shift hours must be between 1 and 16.';
    const hourKeys = Object.keys(DEFAULT_SITE_HOURS) as (keyof typeof DEFAULT_SITE_HOURS)[];
    for (const key of hourKeys) {
      if (!HHMM_RE.test(d[key])) return 'Office hours must be valid times (HH:MM).';
    }
    if (toMinutes(d.late_after_time) < toMinutes(d.shift_start_time)) return 'Late after time must be same as or after shift start.';
    if (toMinutes(d.shift_end_time) <= toMinutes(d.shift_start_time)) return 'Shift end must be after shift start.';
    if (toMinutes(d.lunch_end_time) <= toMinutes(d.lunch_start_time)) return 'Lunch end must be after lunch start.';
    if (toMinutes(d.overtime_after_time) < toMinutes(d.shift_end_time)) return 'Overtime after time must be same as or after shift end.';
    return null;
  };

  const save = async () => {
    if (!draft) return;
    const validation = validate(draft);
    if (validation) {
      setFormError(validation);
      return;
    }
    setSaving(true);
    setFormError(null);
    const payload = {
      name: draft.name.trim(),
      address: draft.address.trim(),
      latitude: draft.latitude,
      longitude: draft.longitude,
      allowed_radius_meters: Math.round(draft.allowed_radius_meters),
      standard_shift_hours: draft.standard_shift_hours,
      shift_start_time: draft.shift_start_time,
      late_after_time: draft.late_after_time,
      lunch_start_time: draft.lunch_start_time,
      lunch_end_time: draft.lunch_end_time,
      shift_end_time: draft.shift_end_time,
      overtime_after_time: draft.overtime_after_time,
      employee_ids: draft.employee_ids,
    };
    try {
      const res = draft.id
        ? await endpoints.updateSite({ id: draft.id, ...payload })
        : await endpoints.createSite(payload);
      setSites(res.sites);
      const employeesRes = await endpoints.listEmployees();
      setEmployees(employeesRes.employees);
      push({
        tone: 'success',
        title: draft.id ? 'Site updated' : 'Site created',
        message: `${res.site.name} · ${res.site.allowed_radius_meters} m radius · ${res.site.assigned_count ?? 0} staff assigned`,
      });
      setDraft(null);
      setFitKey((k) => k + 1);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await endpoints.deleteSite(deleteTarget.id);
      push({ tone: 'success', title: 'Site deleted', message: `${deleteTarget.name} was removed. Assigned staff are now unassigned.` });
      if (draft?.id === deleteTarget.id) setDraft(null);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      push({ tone: 'error', title: 'Delete failed', message: errorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  const draftForMap: DraftSite | null = draft
    ? {
        latitude: draft.latitude,
        longitude: draft.longitude,
        allowed_radius_meters: draft.allowed_radius_meters,
        name: draft.name || 'New site pin',
      }
    : null;

  const radiusPct = draft ? ((draft.allowed_radius_meters - 50) / 450) * 100 : 0;
  const assignedCount = draft ? draft.employee_ids.length : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Configuration"
        title="Geofence sites"
        subtitle="Drop a pin on the map, size the allowed radius and assign the crew that works there."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => startCreate()}>
            <Plus className="h-4 w-4" />
            New site
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="panel p-4">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="mt-2 h-3 w-52" />
                <Skeleton className="mt-4 h-3 w-32" />
              </div>
            ))}
          </div>
          <div className="panel h-[460px] p-4">
            <Skeleton className="h-full w-full" />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          {/* Site list */}
          <div className="order-2 flex min-w-0 flex-col gap-3 xl:order-1">
            <div className="flex items-center justify-between px-1">
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8AA3C0]">
                {sites.length} site{sites.length === 1 ? '' : 's'}
              </div>
              <div className="text-[11px] text-[#546A85]">Click a site to edit</div>
            </div>

            {sites.length === 0 && (
              <div className="panel">
                <EmptyState
                  icon={<MapPin className="h-5 w-5" />}
                  title="No geofence sites yet"
                  message="Click anywhere on the map to drop your first site pin, or use the New site button."
                />
              </div>
            )}

            {sites.map((site) => {
              const selected = draft?.id === site.id;
              return (
                <div
                  key={site.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => startEdit(site)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      startEdit(site);
                    }
                  }}
                  className={`panel cursor-pointer p-4 text-left transition hover:border-[#3B82F6]/30 ${
                    selected ? 'border-[#3B82F6]/50 ring-1 ring-lime-glow/20' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-display text-[15px] font-semibold text-[#F0F5FF]">{site.name}</div>
                      <div className="mt-0.5 truncate text-xs text-[#8AA3C0]">{site.address || 'No address on file'}</div>
                    </div>
                    <Badge tone="lime" className="mono">
                      {site.allowed_radius_meters} m
                    </Badge>
                  </div>

                  <div className="mono mt-3 text-[11px] text-[#546A85]">
                    {Number(site.latitude).toFixed(5)}, {Number(site.longitude).toFixed(5)}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 text-[11px] text-[#8AA3C0]">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" /> {site.assigned_count ?? 0} assigned
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Radio className="h-3.5 w-3.5 text-[#38BDF8]" /> {site.active_count ?? 0} on shift
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="rounded-lg p-1.5 text-[#8AA3C0] transition hover:bg-white/5 hover:text-[#3B82F6]"
                        onClick={(e) => {
                          e.stopPropagation();
                          startEdit(site);
                        }}
                        aria-label={`Edit ${site.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className="rounded-lg p-1.5 text-[#8AA3C0] transition hover:bg-[#F87171]/10 hover:text-[#F87171]"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(site);
                        }}
                        aria-label={`Delete ${site.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Map + editor */}
          <div className="order-1 flex min-w-0 flex-col gap-5 xl:order-2">
            <div className="panel overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#F0F5FF]">
                    {draft ? (draft.id ? 'Move the pin or resize the radius' : 'Place your new site') : 'Geofence map'}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#8AA3C0]">
                    {draft
                      ? 'Click anywhere on the map to reposition the pin — the circle updates live with the radius slider.'
                      : 'Click the map to drop a new site pin, or pick a site on the left to edit it.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MapLegend theme={theme} onThemeChange={setTheme} />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setFitKey((k) => k + 1);
                      setFlyTo(null);
                    }}
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                    Fit all
                  </button>
                </div>
              </div>
              <div className="relative h-[420px] border-t border-white/[0.06] sm:h-[460px]">
                <SiteOverviewMap
                  sites={sites}
                  draft={draftForMap}
                  theme={theme}
                  onPick={handlePick}
                  flyTo={flyTo}
                  fitKey={fitKey}
                />
                {draft && (
                  <div className="pointer-events-none absolute left-3 top-3 z-[500] rounded-xl border border-[#38BDF8]/30 bg-[#060D1A]/90 px-3 py-2 backdrop-blur">
                    <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#38BDF8]">Draft pin</div>
                    <div className="mono mt-0.5 text-xs text-[#F0F5FF]">
                      {draft.latitude.toFixed(6)}, {draft.longitude.toFixed(6)}
                    </div>
                    <div className="mono text-[11px] text-[#8AA3C0]">radius {draft.allowed_radius_meters} m</div>
                  </div>
                )}
              </div>
            </div>

            {draft ? (
              <div ref={editorRef} className="panel p-5 sm:p-6">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#3B82F6]/80">
                      {draft.id ? 'Edit site' : 'New geofence site'}
                    </div>
                    <h2 className="mt-1 font-display text-xl font-semibold text-[#F0F5FF]">
                      {draft.name.trim() || 'Untitled site'}
                    </h2>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(null)}>
                    <X className="h-3.5 w-3.5" />
                    Close
                  </button>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="site-name">
                      Site name
                    </label>
                    <input
                      id="site-name"
                      className="field"
                      placeholder="e.g. Downtown Flagship Store"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      maxLength={80}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="site-address">
                      Address
                    </label>
                    <input
                      id="site-address"
                      className="field"
                      placeholder="Street, city, postal code"
                      value={draft.address}
                      onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                      maxLength={200}
                      required
                      aria-required="true"
                    />
                    <div className="mt-1 text-[11px] text-[#546A85]">
                      Address is required. It fills from the place search, the map pin, or Use my location.
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="site-place-search">
                      Search a place anywhere in India
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="site-place-search"
                        className="field flex-1"
                        placeholder="e.g. Connaught Place, Delhi or MG Road, Bengaluru"
                        value={placeQuery}
                        onChange={(e) => setPlaceQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void searchPlace();
                          }
                        }}
                        maxLength={120}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => void searchPlace()}
                        disabled={placeSearching}
                      >
                        {placeSearching ? <Spinner /> : <MapPin className="h-4 w-4" />}
                        Search
                      </button>
                    </div>
                    {placeError && <div className="mt-2 text-[11px] text-[#F87171]">{placeError}</div>}
                    {placeResults.length > 0 && (
                      <ul className="scroll-thin mt-2 max-h-56 overflow-y-auto rounded-xl border border-white/10 bg-[#0A1424]">
                        {placeResults.map((r, i) => (
                          <li key={`${r.lat}-${r.lng}-${i}`} className="border-b border-white/[0.06] last:border-b-0">
                            <button
                              type="button"
                              onClick={() => pickPlace(r)}
                              className="flex w-full items-start gap-2 px-3 py-2.5 text-left text-xs text-[#C8D8EC] transition hover:bg-white/[0.05]"
                            >
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3B82F6]" />
                              <span className="min-w-0">
                                <span className="block">{r.display_name}</span>
                                <span className="mono mt-0.5 block text-[10px] text-[#546A85]">
                                  {r.lat.toFixed(5)}, {r.lng.toFixed(5)}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <div className="mb-2 flex items-end justify-between gap-3">
                      <label className="label mb-0" htmlFor="site-radius">
                        Allowed punch radius
                      </label>
                      <div className="flex items-baseline gap-2">
                        <span className="mono font-display text-2xl font-semibold text-[#3B82F6]">
                          {draft.allowed_radius_meters}
                          <span className="ml-1 text-sm text-[#8AA3C0]">m</span>
                        </span>
                        <span className="mono text-[11px] text-[#546A85]">
                          ≈ {(draft.allowed_radius_meters / 1609.34).toFixed(2)} mi
                        </span>
                      </div>
                    </div>
                    <input
                      id="site-radius"
                      type="range"
                      min={50}
                      max={500}
                      step={10}
                      value={draft.allowed_radius_meters}
                      onChange={(e) => setDraft({ ...draft, allowed_radius_meters: Number(e.target.value) })}
                      className="range-lime"
                      style={{ '--pct': `${radiusPct}%` } as CSSProperties}
                    />
                    <div className="mt-1.5 flex justify-between text-[10px] font-medium text-[#546A85]">
                      <span>50 m</span>
                      <span>150 m</span>
                      <span>300 m</span>
                      <span>500 m</span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {RADIUS_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setDraft({ ...draft, allowed_radius_meters: preset })}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                            draft.allowed_radius_meters === preset
                              ? 'border-[#3B82F6]/50 bg-[#3B82F6]/10 text-[#3B82F6]'
                              : 'border-white/10 bg-white/[0.02] text-[#8AA3C0] hover:border-white/20 hover:text-[#F0F5FF]'
                          }`}
                        >
                          {preset} m
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="label mb-0">Coordinates</div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={useMyLocation}
                        disabled={locating}
                      >
                        {locating ? <Spinner /> : <Crosshair className="h-3.5 w-3.5" />}
                        {locating ? 'Finding location…' : 'Use my location'}
                      </button>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#546A85]">
                      Use the button for this device. Search a place above, click the map, or type the values. Latitude, longitude and address fill each other.
                    </div>
                  </div>

                  <div>
                    <label className="label" htmlFor="site-lat">
                      Latitude
                    </label>
                    <input
                      id="site-lat"
                      type="number"
                      step="0.000001"
                      className="field mono"
                      value={draft.latitude}
                      onChange={(e) => setDraft({ ...draft, latitude: Number(e.target.value) })}
                      onBlur={(e) => autoFillAddress(Number(e.target.value), draft.longitude)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="site-lng">
                      Longitude
                    </label>
                    <input
                      id="site-lng"
                      type="number"
                      step="0.000001"
                      className="field mono"
                      value={draft.longitude}
                      onChange={(e) => setDraft({ ...draft, longitude: Number(e.target.value) })}
                      onBlur={(e) => autoFillAddress(draft.latitude, Number(e.target.value))}
                    />
                  </div>

                  <div>
                    <label className="label" htmlFor="site-shift">
                      Standard shift hours
                    </label>
                    <input
                      id="site-shift"
                      type="number"
                      min={1}
                      max={16}
                      step={0.5}
                      className="field mono"
                      value={draft.standard_shift_hours}
                      onChange={(e) => setDraft({ ...draft, standard_shift_hours: Number(e.target.value) })}
                    />
                  </div>
                  <div className="flex items-end">
                    <div className="panel-inset w-full px-3.5 py-3 text-[11px] leading-relaxed text-[#8AA3C0]">
                      Radius is enforced with the Haversine formula at punch-in and punch-out. Allowed range:{' '}
                      <span className="mono text-[#C8D8EC]">50–500 m</span>.
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#546A85]">Office hours (IST)</div>
                    <div className="mt-0.5 text-[11px] text-[#546A85]">
                      The app shows these times to staff assigned to this site. Late and overtime counts use them too.
                    </div>
                    <div className="mt-3 grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="label" htmlFor="site-shift-start">Shift starts</label>
                        <input
                          id="site-shift-start"
                          type="time"
                          className="field mono"
                          value={draft.shift_start_time}
                          onChange={(e) => setDraft({ ...draft, shift_start_time: e.target.value || DEFAULT_SITE_HOURS.shift_start_time })}
                        />
                      </div>
                      <div>
                        <label className="label" htmlFor="site-late-after">Late after</label>
                        <input
                          id="site-late-after"
                          type="time"
                          className="field mono"
                          value={draft.late_after_time}
                          onChange={(e) => setDraft({ ...draft, late_after_time: e.target.value || DEFAULT_SITE_HOURS.late_after_time })}
                        />
                      </div>
                      <div>
                        <label className="label" htmlFor="site-shift-end">Shift ends</label>
                        <input
                          id="site-shift-end"
                          type="time"
                          className="field mono"
                          value={draft.shift_end_time}
                          onChange={(e) => setDraft({ ...draft, shift_end_time: e.target.value || DEFAULT_SITE_HOURS.shift_end_time })}
                        />
                      </div>
                      <div>
                        <label className="label" htmlFor="site-overtime-after">Overtime after</label>
                        <input
                          id="site-overtime-after"
                          type="time"
                          className="field mono"
                          value={draft.overtime_after_time}
                          onChange={(e) => setDraft({ ...draft, overtime_after_time: e.target.value || DEFAULT_SITE_HOURS.overtime_after_time })}
                        />
                      </div>
                      <div>
                        <label className="label" htmlFor="site-lunch-start">Lunch starts</label>
                        <input
                          id="site-lunch-start"
                          type="time"
                          className="field mono"
                          value={draft.lunch_start_time}
                          onChange={(e) => setDraft({ ...draft, lunch_start_time: e.target.value || DEFAULT_SITE_HOURS.lunch_start_time })}
                        />
                      </div>
                      <div>
                        <label className="label" htmlFor="site-lunch-end">Lunch ends</label>
                        <input
                          id="site-lunch-end"
                          type="time"
                          className="field mono"
                          value={draft.lunch_end_time}
                          onChange={(e) => setDraft({ ...draft, lunch_end_time: e.target.value || DEFAULT_SITE_HOURS.lunch_end_time })}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div>
                        <div className="label mb-0">Assign employees to this site</div>
                        <div className="mt-0.5 text-[11px] text-[#546A85]">
                          Selected employees will be moved to this geofence. Unselected staff currently here are unassigned.
                        </div>
                      </div>
                      <Badge tone={assignedCount > 0 ? 'lime' : 'muted'}>{assignedCount} selected</Badge>
                    </div>

                    {employees.length === 0 ? (
                      <div className="panel-inset px-4 py-5 text-center text-xs text-[#8AA3C0]">
                        No field employees exist yet. Add employees from the Employees page first.
                      </div>
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {employees.map((emp) => {
                          const checked = draft.employee_ids.includes(emp.id);
                          const elsewhere = emp.site_id !== null && emp.site_id !== draft.id;
                          return (
                            <label
                              key={emp.id}
                              className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition ${
                                checked
                                  ? 'border-[#3B82F6]/40 bg-[#3B82F6]/[0.07]'
                                  : 'border-white/[0.07] bg-white/[0.02] hover:border-white/15'
                              }`}
                            >
                              <input
                                type="checkbox"
                                className="sr-only"
                                checked={checked}
                                onChange={() => toggleEmployee(emp.id)}
                              />
                              <span
                                className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                                  checked
                                    ? 'border-[#3B82F6] bg-[#3B82F6] text-[#0a0e05]'
                                    : 'border-white/20 text-transparent'
                                }`}
                              >
                                <Check className="h-3.5 w-3.5" />
                              </span>
                              <Avatar name={emp.full_name} size="sm" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-[#F0F5FF]">{emp.full_name}</span>
                                <span className="block truncate text-[11px] text-[#546A85]">
                                  {emp.employee_code || '—'}
                                  {elsewhere ? ` · currently at ${emp.site_name || 'another site'}` : ''}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {formError && (
                  <div className="mt-4 rounded-xl border border-[#F87171]/30 bg-[#F87171]/[0.08] px-3.5 py-3 text-[13px] text-[#ffb3b3]">
                    {formError}
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
                  <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)} disabled={saving}>
                    Cancel
                  </button>
                  <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
                    {saving ? <Spinner /> : <Save className="h-4 w-4" />}
                    {draft.id ? 'Save changes' : 'Create site'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="panel p-6">
                <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
                    <MapPin className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-display text-base font-semibold text-[#F0F5FF]">How geofences work</h3>
                    <p className="mt-1 text-sm leading-relaxed text-[#8AA3C0]">
                      Every punch-in and punch-out is validated against the assigned site: the Haversine distance between the
                      submitted GPS fix and the site pin must not exceed the allowed radius. Mocked GPS is rejected with 403
                      and fixes with more than 40 m accuracy are rejected with 400.
                    </p>
                  </div>
                  <button type="button" className="btn btn-ghost" onClick={() => startCreate()}>
                    <Plus className="h-4 w-4" />
                    New site
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete geofence site?"
        message={
          deleteTarget
            ? `${deleteTarget.name} will be removed. ${deleteTarget.assigned_count ?? 0} assigned employee(s) will become unassigned and historical attendance keeps its records without a site link.`
            : ''
        }
        confirmLabel="Delete site"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
