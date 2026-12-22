// Core geofence + attendance validation shared by punch-in, punch-out and the device simulator.
import supabase from '../../handlers/db-client.js';
import { calculateHaversineDistance, round } from './geo.js';

export const MAX_GPS_ACCURACY_METERS = 40;

// Lunch window: 1:30 PM – 2:15 PM IST (45 minutes). Employees may be outside
// the geofence during this window without an outside-zone alert.
export const LUNCH_START_MINUTES = 13 * 60 + 30; // 13:30 IST
export const LUNCH_END_MINUTES = 14 * 60 + 15; // 14:15 IST
const IST_OFFSET_MINUTES = 330;
const MINUTES_PER_DAY = 24 * 60;

/** Minutes since midnight in IST (UTC+5:30) for the given instant. */
export function istMinutesOfDay(date = new Date()) {
  const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes();
  return (utcMinutes + IST_OFFSET_MINUTES) % MINUTES_PER_DAY;
}

/** True when the instant falls inside the daily 1:30 PM – 2:15 PM IST lunch break. */
export function isLunchBreak(date = new Date()) {
  const minutes = istMinutesOfDay(date);
  return minutes >= LUNCH_START_MINUTES && minutes < LUNCH_END_MINUTES;
}

export const OUTSIDE_ALERT_THROTTLE_MINUTES = 5;

/**
 * Logs an OUT_OF_GEOFENCE alert for a live location ping. Skips the lunch
 * window and throttles repeated alerts so one outside trip creates one alert
 * every few minutes instead of one per ping.
 */
export async function maybeLogOutsideAlert({
  user,
  site,
  lat,
  lng,
  distanceMeters,
  allowedRadius,
  gpsAccuracy,
  companyId,
  at = new Date(),
  throttleMinutes = OUTSIDE_ALERT_THROTTLE_MINUTES,
}) {
  if (isLunchBreak(at)) return { logged: false, reason: 'LUNCH_BREAK' };
  try {
    const since = new Date(at.getTime() - throttleMinutes * 60_000).toISOString();
    const { data: recent, error: recentErr } = await supabase
      .from('geofence_alerts')
      .select('id')
      .eq('user_id', user.id)
      .eq('reason', 'OUT_OF_GEOFENCE')
      .gte('created_at', since)
      .limit(1);
    if (recentErr) throw recentErr;
    if (recent && recent.length) return { logged: false, reason: 'THROTTLED' };
    await logGeofenceAlert({
      userId: user.id,
      siteId: site?.id ?? null,
      lat,
      lng,
      distanceMeters,
      allowedRadius: allowedRadius ?? site?.allowed_radius_meters ?? null,
      reason: 'OUT_OF_GEOFENCE',
      gpsAccuracy,
      companyId: companyId ?? user?.company_id ?? site?.company_id ?? null,
    });
    return { logged: true };
  } catch (err) {
    console.warn('[attendance-core] outside alert failed:', err.message);
    return { logged: false, reason: 'ERROR' };
  }
}

export function parseBool(value) {
  return value === true || value === 'true' || value === '1' || value === 1;
}

export function parseNumber(value) {
  if (value === null || value === undefined || value === '') return NaN;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
}

/** Validates the raw GPS fields. Returns normalized values or { error, status, message }. */
export function validateGpsPayload(fields = {}) {
  const lat = parseNumber(fields.lat ?? fields.latitude);
  const lng = parseNumber(fields.lng ?? fields.longitude ?? fields.lon);
  const accuracy = parseNumber(fields.gps_accuracy ?? fields.accuracy);
  const isMocked = parseBool(fields.is_mocked ?? fields.isMocked);
  const batteryRaw = parseNumber(fields.battery);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return { error: 'INVALID_COORDINATES', status: 400, message: 'lat and lng must be valid WGS84 coordinates' };
  }
  if (!Number.isFinite(accuracy) || accuracy < 0) {
    return { error: 'GPS_ACCURACY_REQUIRED', status: 400, message: 'gps_accuracy (meters) is required' };
  }
  return {
    lat,
    lng,
    accuracy,
    isMocked,
    battery: Number.isFinite(batteryRaw) ? Math.max(0, Math.min(100, Math.round(batteryRaw))) : null,
  };
}

async function logGeofenceAlert({ userId, siteId, lat, lng, distanceMeters, allowedRadius, reason, gpsAccuracy, companyId }) {
  try {
    await supabase.from('geofence_alerts').insert({
      user_id: userId,
      site_id: siteId ?? null,
      company_id: companyId ?? null,
      lat: lat ?? null,
      lng: lng ?? null,
      distance_meters: distanceMeters ?? null,
      allowed_radius: allowedRadius ?? null,
      reason,
      gps_accuracy: gpsAccuracy ?? null,
    });
  } catch (err) {
    console.warn('[attendance-core] failed to log geofence alert:', err.message);
  }
}

/**
 * evaluatePunchAttempt — enforces the strict security rules in order:
 *   1. is_mocked === true            -> 403 MOCKED_LOCATION
 *   2. gps_accuracy > 40 m           -> 400 GPS_ACCURACY_TOO_LOW
 *   3. no assigned site              -> 400 NO_SITE_ASSIGNED
 *   4. distance > allowed_radius     -> 403 OUT_OF_GEOFENCE { distance_meters, allowed_radius }
 */
export async function evaluatePunchAttempt({ user, site, gps }) {
  const companyId = user?.company_id ?? site?.company_id ?? null;
  const distanceToSite = site
    ? round(calculateHaversineDistance(gps.lat, gps.lng, Number(site.latitude), Number(site.longitude)), 2)
    : null;

  if (gps.isMocked) {
    await logGeofenceAlert({
      userId: user.id,
      siteId: site?.id ?? null,
      lat: gps.lat,
      lng: gps.lng,
      distanceMeters: distanceToSite,
      allowedRadius: site?.allowed_radius_meters ?? null,
      reason: 'MOCKED_LOCATION',
      gpsAccuracy: gps.accuracy,
      companyId,
    });
    return {
      ok: false,
      status: 403,
      body: {
        error: 'MOCKED_LOCATION',
        message: 'Mocked / spoofed GPS detected. Disable mock-location apps and try again.',
      },
    };
  }

  if (gps.accuracy > MAX_GPS_ACCURACY_METERS) {
    await logGeofenceAlert({
      userId: user.id,
      siteId: site?.id ?? null,
      lat: gps.lat,
      lng: gps.lng,
      distanceMeters: distanceToSite,
      allowedRadius: site?.allowed_radius_meters ?? null,
      reason: 'LOW_GPS_ACCURACY',
      gpsAccuracy: gps.accuracy,
      companyId,
    });
    return {
      ok: false,
      status: 400,
      body: {
        error: 'GPS_ACCURACY_TOO_LOW',
        message: `GPS accuracy is ${round(gps.accuracy, 1)} m; it must be ${MAX_GPS_ACCURACY_METERS} m or better.`,
        gps_accuracy: round(gps.accuracy, 2),
        max_allowed: MAX_GPS_ACCURACY_METERS,
      },
    };
  }

  if (!site) {
    return {
      ok: false,
      status: 400,
      body: { error: 'NO_SITE_ASSIGNED', message: 'No geofence site is assigned to this employee. Contact your administrator.' },
    };
  }

  if (distanceToSite > Number(site.allowed_radius_meters)) {
    await logGeofenceAlert({
      userId: user.id,
      siteId: site.id,
      lat: gps.lat,
      lng: gps.lng,
      distanceMeters: distanceToSite,
      allowedRadius: site.allowed_radius_meters,
      reason: 'OUT_OF_GEOFENCE',
      gpsAccuracy: gps.accuracy,
      companyId,
    });
    return {
      ok: false,
      status: 403,
      body: {
        error: 'OUT_OF_GEOFENCE',
        distance_meters: distanceToSite,
        allowed_radius: Number(site.allowed_radius_meters),
        message: `You are ${Math.round(distanceToSite)} m from ${site.name}; the allowed radius is ${site.allowed_radius_meters} m.`,
      },
    };
  }

  return { ok: true, distance_meters: distanceToSite, allowed_radius: Number(site.allowed_radius_meters) };
}

export async function getActiveShift(userId) {
  const { data, error } = await supabase
    .from('attendance_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'PUNCHED_IN')
    .order('punch_in_time', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}
