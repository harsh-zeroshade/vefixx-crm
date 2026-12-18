// Geospatial helpers — Haversine great-circle distance (meters).
export const EARTH_RADIUS_METERS = 6371000;

export function round(value, digits = 2) {
  const f = 10 ** digits;
  return Math.round((Number(value) + Number.EPSILON) * f) / f;
}

/**
 * calculateHaversineDistance(lat1, lon1, lat2, lon2) -> meters
 * Uses the Haversine formula on a spherical Earth of mean radius 6,371,000 m.
 */
export function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  const coords = [lat1, lon1, lat2, lon2].map(Number);
  if (coords.some((c) => !Number.isFinite(c))) throw new TypeError('All coordinates must be finite numbers');
  const [la1, lo1, la2, lo2] = coords;
  if (Math.abs(la1) > 90 || Math.abs(la2) > 90) throw new RangeError('Latitude must be between -90 and 90');
  if (Math.abs(lo1) > 180 || Math.abs(lo2) > 180) throw new RangeError('Longitude must be between -180 and 180');

  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(la2 - la1);
  const dLon = toRad(lo2 - lo1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(la1)) * Math.cos(toRad(la2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

/** Offset a coordinate by meters along a bearing (degrees). Used by the field-device simulator. */
export function offsetCoordinate(lat, lng, meters, bearingDeg) {
  const bearing = (bearingDeg * Math.PI) / 180;
  const dLat = (meters * Math.cos(bearing)) / 111320;
  const dLng = (meters * Math.sin(bearing)) / (111320 * Math.cos((lat * Math.PI) / 180) || 1);
  return { lat: lat + dLat, lng: lng + dLng };
}
