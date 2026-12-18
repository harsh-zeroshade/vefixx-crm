import type { LocationFix, Site } from '../types';
import { bearingDegrees, offsetLatLng } from './geo';

/** Fallback centre used on web before the assigned site loads. */
const WEB_FALLBACK_SITE: Site = {
  id: 'web-preview',
  name: 'Web preview',
  lat: 28.4947,
  lng: 77.0894,
  allowedRadiusMeters: 150,
};

/**
 * Browsers cannot provide reliable device GPS, so the web preview uses a
 * simulated fix inside the site geofence. Native apps use real device GPS.
 */
export function simulateFix(site: Site | null, tick: number): LocationFix {
  const target = site ?? WEB_FALLBACK_SITE;
  const radius = target.allowedRadiusMeters || 120;
  const bearing = (35 + tick * 0.6) % 360;
  const distance = Math.max(4, radius * 0.38 + Math.sin(tick / 4) * 2.5);
  const bearingRad = (bearing * Math.PI) / 180;
  const north = Math.cos(bearingRad) * distance;
  const east = Math.sin(bearingRad) * distance;
  const position = offsetLatLng(target.lat, target.lng, north, east);
  const accuracy = Math.max(2, 7 + Math.sin(tick / 3) * 2);

  return {
    lat: position.lat,
    lng: position.lng,
    accuracy,
    altitude: 14 + Math.sin(tick / 5) * 1.2,
    speed: 0.4 + Math.abs(Math.sin(tick / 7)) * 0.8,
    heading: bearingDegrees(target.lat, target.lng, position.lat, position.lng),
    mocked: false,
    timestamp: Date.now(),
    source: 'simulated',
  };
}
