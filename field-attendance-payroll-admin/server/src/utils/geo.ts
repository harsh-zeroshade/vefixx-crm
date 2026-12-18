// Haversine great-circle distance — the geofence engine's core primitive.
export const EARTH_RADIUS_METERS = 6371000;

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
}

/**
 * calculateHaversineDistance(lat1, lon1, lat2, lon2) -> meters
 * Uses the Haversine formula on a spherical Earth with mean radius 6,371,000 m.
 */
export function calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const coords = [lat1, lon1, lat2, lon2];
  if (coords.some((c) => typeof c !== 'number' || !Number.isFinite(c))) {
    throw new TypeError('calculateHaversineDistance: all coordinates must be finite numbers');
  }
  if (Math.abs(lat1) > 90 || Math.abs(lat2) > 90) {
    throw new RangeError('calculateHaversineDistance: latitude must be between -90 and 90');
  }
  if (Math.abs(lon1) > 180 || Math.abs(lon2) > 180) {
    throw new RangeError('calculateHaversineDistance: longitude must be between -180 and 180');
  }

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/** Offset a coordinate by `meters` along a compass bearing (degrees). Used by tests and simulators. */
export function offsetCoordinate(lat: number, lng: number, meters: number, bearingDeg: number): { lat: number; lng: number } {
  const bearing = (bearingDeg * Math.PI) / 180;
  const dLat = (meters * Math.cos(bearing)) / 111320;
  const dLng = (meters * Math.sin(bearing)) / (111320 * Math.cos((lat * Math.PI) / 180) || 1);
  return { lat: lat + dLat, lng: lng + dLng };
}
