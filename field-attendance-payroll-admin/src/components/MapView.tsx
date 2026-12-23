import { Fragment, useEffect, type ReactNode } from 'react';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import type { LiveStaff, Site } from '../lib/types';
import { fmtMeters, fmtTimeUTC, initials as getInitials, timeAgo } from '../lib/format';

export type MapTheme = 'dark' | 'osm';

const CARTO_KEY = (import.meta.env.VITE_CARTO_API_KEY as string | undefined)?.trim();
const CARTO_QUERY = CARTO_KEY ? `?key=${encodeURIComponent(CARTO_KEY)}` : '';

export const TILE_LAYERS: Record<MapTheme, { url: string; attribution: string; subdomains: string; label: string }> = {
  dark: {
    // CARTO Dark Matter — uses the project CARTO API key when set.
    url: `https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png${CARTO_QUERY}`,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    subdomains: 'abcd',
    label: 'Dark',
  },
  osm: {
    // Standard OpenStreetMap — always free, no key required.
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    subdomains: 'abc',
    label: 'Street',
  },
};

export function siteMarkerIcon(draft = false): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div class="gp-site-marker ${draft ? 'is-draft' : ''}"><span></span></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

export function staffMarkerIcon(initials: string, outside: boolean, selected: boolean): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div class="gp-staff-marker ${outside ? 'is-outside' : ''} ${selected ? 'is-selected' : ''}"><span class="gp-staff-pulse"></span><span class="gp-staff-badge">${initials}</span></div>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    popupAnchor: [0, -18],
  });
}

function ClickCatcher({ onPick }: { onPick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      if (onPick) onPick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function FitBounds({ points, fitKey }: { points: [number, number][]; fitKey?: string | number }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    if (points.length === 1) {
      map.setView(points[0], 15);
      return;
    }
    map.fitBounds(L.latLngBounds(points), { padding: [56, 56], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);
  return null;
}

function FlyTo({ lat, lng, zoom, flyKey }: { lat: number; lng: number; zoom?: number; flyKey: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([lat, lng], zoom ?? Math.max(map.getZoom(), 15), { duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyKey]);
  return null;
}

interface BaseMapProps {
  center: [number, number];
  zoom: number;
  theme?: MapTheme;
  className?: string;
  onPick?: (lat: number, lng: number) => void;
  children: ReactNode;
  fitPoints?: [number, number][];
  fitKey?: string | number;
  flyTo?: { lat: number; lng: number; zoom?: number; key: number } | null;
}

export function BaseMap({
  center,
  zoom,
  theme = 'dark',
  className = '',
  onPick,
  children,
  fitPoints,
  fitKey,
  flyTo,
}: BaseMapProps) {
  const tile = TILE_LAYERS[theme];
  return (
    <MapContainer
      center={center}
      zoom={zoom}
      scrollWheelZoom
      className={`h-full w-full ${onPick ? 'cursor-crosshair' : ''} ${className}`}
      attributionControl
      zoomControl
    >
      <TileLayer key={theme} url={tile.url} attribution={tile.attribution} subdomains={tile.subdomains} maxZoom={19} />
      <ClickCatcher onPick={onPick} />
      {fitPoints && fitPoints.length > 0 && <FitBounds points={fitPoints} fitKey={fitKey} />}
      {flyTo && <FlyTo lat={flyTo.lat} lng={flyTo.lng} zoom={flyTo.zoom} flyKey={flyTo.key} />}
      {children}
    </MapContainer>
  );
}

/* ------------------------------------------------------------------ */
/* Site manager map: all geofence sites + live draft pin/circle        */
/* ------------------------------------------------------------------ */

export interface DraftSite {
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
  name?: string;
}

export function SiteOverviewMap({
  sites,
  draft,
  theme,
  onPick,
  flyTo,
  fitKey,
}: {
  sites: Site[];
  draft: DraftSite | null;
  theme: MapTheme;
  onPick?: (lat: number, lng: number) => void;
  flyTo?: { lat: number; lng: number; zoom?: number; key: number } | null;
  fitKey?: string | number;
}) {
  const points: [number, number][] = sites.map((s) => [s.latitude, s.longitude]);
  if (draft) points.push([draft.latitude, draft.longitude]);

  return (
    <BaseMap
      center={[22.5, 82.5]}
      zoom={5}
      theme={theme}
      onPick={onPick}
      fitPoints={points}
      fitKey={fitKey}
      flyTo={flyTo}
    >
      {sites.map((site) => (
        <Fragment key={site.id}>
          <Circle
            center={[site.latitude, site.longitude]}
            radius={site.allowed_radius_meters}
            pathOptions={{
              color: '#3B82F6',
              weight: 1.5,
              opacity: 0.8,
              fillColor: '#3B82F6',
              fillOpacity: 0.07,
              dashArray: '4 6',
            }}
          />
          <Marker position={[site.latitude, site.longitude]} icon={siteMarkerIcon(false)}>
            <Popup>
              <div className="min-w-[170px]">
                <div className="font-display text-[13px] font-semibold text-[#F0F5FF]">{site.name}</div>
                {site.address && <div className="mt-0.5 text-[11px] text-[#8AA3C0]">{site.address}</div>}
                <div className="mono mt-2 flex items-center justify-between gap-3 text-[11px] text-[#A8BDD4]">
                  <span>radius {site.allowed_radius_meters} m</span>
                  <span>{site.assigned_count ?? 0} staff</span>
                </div>
              </div>
            </Popup>
          </Marker>
        </Fragment>
      ))}

      {draft && (
        <>
          <Circle
            center={[draft.latitude, draft.longitude]}
            radius={draft.allowed_radius_meters}
            pathOptions={{ color: '#38BDF8', weight: 2, opacity: 0.95, fillColor: '#38BDF8', fillOpacity: 0.13 }}
          />
          <Marker position={[draft.latitude, draft.longitude]} icon={siteMarkerIcon(true)} zIndexOffset={800}>
            <Popup>
              <div className="min-w-[150px]">
                <div className="font-display text-[13px] font-semibold text-[#F0F5FF]">{draft.name || 'New site pin'}</div>
                <div className="mono mt-1 text-[11px]" style={{ color: '#38BDF8' }}>
                  {draft.latitude.toFixed(6)}, {draft.longitude.toFixed(6)}
                </div>
                <div className="mono mt-0.5 text-[11px] text-[#A8BDD4]">allowed radius {draft.allowed_radius_meters} m</div>
              </div>
            </Popup>
          </Marker>
        </>
      )}
    </BaseMap>
  );
}

/* ------------------------------------------------------------------ */
/* Live tracking map: geofences + staff markers + daily route polylines */
/* ------------------------------------------------------------------ */

export function TrackingMap({
  staff,
  sites,
  theme,
  selectedUserId,
  onSelect,
  flyTo,
  fitKey,
}: {
  staff: LiveStaff[];
  sites: Site[];
  theme: MapTheme;
  selectedUserId: number | null;
  onSelect: (userId: number) => void;
  flyTo?: { lat: number; lng: number; zoom?: number; key: number } | null;
  fitKey?: string | number;
}) {
  const points: [number, number][] = [
    ...sites.map((s) => [s.latitude, s.longitude] as [number, number]),
    ...staff.map((s) => [s.latest_position.lat, s.latest_position.lng] as [number, number]),
  ];

  return (
    <BaseMap center={[22.5, 82.5]} zoom={5} theme={theme} fitPoints={points} fitKey={fitKey} flyTo={flyTo}>
      {sites.map((site) => (
        <Fragment key={`site-${site.id}`}>
          <Circle
            center={[site.latitude, site.longitude]}
            radius={site.allowed_radius_meters}
            pathOptions={{
              color: '#546A85',
              weight: 1,
              opacity: 0.55,
              fillColor: '#3B82F6',
              fillOpacity: 0.05,
              dashArray: '3 7',
            }}
          />
          <Marker position={[site.latitude, site.longitude]} icon={siteMarkerIcon(false)} interactive={false} />
        </Fragment>
      ))}

      {staff.map((person) => {
        const selected = person.user_id === selectedUserId;
        const color = person.outside_geofence ? '#F87171' : selected ? '#3B82F6' : '#38BDF8';
        return (
          <Fragment key={`staff-${person.user_id}`}>
            {person.route.length > 1 && (
              <Polyline
                positions={person.route.map((p) => [p.lat, p.lng] as [number, number])}
                pathOptions={{
                  color,
                  weight: selected ? 3.5 : 2,
                  opacity: selected ? 0.95 : 0.55,
                  dashArray: selected ? undefined : '1 7',
                  lineCap: 'round',
                  lineJoin: 'round',
                }}
              />
            )}
            <Marker
              position={[person.latest_position.lat, person.latest_position.lng]}
              icon={staffMarkerIcon(getInitials(person.full_name), person.outside_geofence, selected)}
              eventHandlers={{ click: () => onSelect(person.user_id) }}
              zIndexOffset={selected ? 1000 : 200}
            >
              <Popup>
                <div className="min-w-[190px]">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display text-[13px] font-semibold text-[#F0F5FF]">{person.full_name}</span>
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide"
                      style={{
                        background: person.outside_geofence ? 'rgba(248,113,113,.18)' : 'rgba(59,130,246,.14)',
                        color: person.outside_geofence ? '#FCA5A5' : '#38BDF8',
                      }}
                    >
                      {person.outside_geofence ? 'Outside zone' : 'Inside zone'}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#8AA3C0]">{person.site_name}</div>
                  <div className="mono mt-2 space-y-0.5 text-[11px] text-[#A8BDD4]">
                    <div>
                      distance {fmtMeters(person.distance_from_site_meters)} / {person.allowed_radius_meters} m
                    </div>
                    <div>battery {person.last_ping?.battery ?? '—'}% · pings {person.ping_count}</div>
                    <div>last ping {person.last_ping ? fmtTimeUTC(person.last_ping.recorded_at) : '—'}</div>
                  </div>
                </div>
              </Popup>
            </Marker>
          </Fragment>
        );
      })}
    </BaseMap>
  );
}

export function MapLegend({ theme, onThemeChange }: { theme: MapTheme; onThemeChange: (t: MapTheme) => void }) {
  return (
    <div className="pointer-events-auto flex items-center gap-1 rounded-xl p-1 backdrop-blur"
      style={{ background: 'rgba(10,20,36,0.88)', border: '1px solid rgba(255,255,255,0.1)' }}>
      {(Object.keys(TILE_LAYERS) as MapTheme[]).map((key) => (
        <button
          key={key}
          type="button"
          onClick={() => onThemeChange(key)}
          className="rounded-lg px-2.5 py-1 text-[11px] font-semibold transition"
          style={
            theme === key
              ? { background: '#3B82F6', color: '#fff' }
              : { color: '#8AA3C0' }
          }
        >
          {TILE_LAYERS[key].label}
        </button>
      ))}
    </div>
  );
}

export function relativePing(ts: string | null | undefined): string {
  return ts ? timeAgo(ts) : 'no pings yet';
}
