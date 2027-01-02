// Core geofence + attendance validation shared by punch-in, punch-out and the device simulator.
import supabase from '../../handlers/db-client.js';
import { calculateHaversineDistance, round } from './geo.js';

export const MAX_GPS_ACCURACY_METERS = 40;

// Office timing (IST): punch-in 10:00 AM, late after 10:20 AM.
export const PUNCH_IN_MINUTES = 10 * 60; // 10:00 IST
export const PUNCH_IN_LATE_AFTER_MINUTES = 10 * 60 + 20; // 10:20 IST
// Lunch window: 1:45 PM – 2:30 PM IST. Employees may be outside the geofence
// during this window without an outside-zone alert.
export const LUNCH_START_MINUTES = 13 * 60 + 45; // 13:45 IST
export const LUNCH_END_MINUTES = 14 * 60 + 30; // 14:30 IST
// Punch-out 7:00 PM; overtime after 7:30 PM.
export const PUNCH_OUT_MINUTES = 19 * 60; // 19:00 IST
export const PUNCH_OUT_OVERTIME_AFTER_MINUTES = 19 * 60 + 30; // 19:30 IST
// Office days: Monday to Saturday (JS getDay: 1..6).
export const WORKDAY_NUMBERS = [1, 2, 3, 4, 5, 6];
const IST_OFFSET_MINUTES = 330;
const MINUTES_PER_DAY = 24 * 60;

// Default office hours per site (IST, 'HH:MM'). Each site can override these.
export const DEFAULT_OFFICE_HOURS = {
  shift_start_time: '10:00',
  late_after_time: '10:20',
  lunch_start_time: '13:45',
  lunch_end_time: '14:30',
  shift_end_time: '19:00',
  overtime_after_time: '19:30',
};
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Convert 'HH:MM' to minutes since midnight. Returns null when invalid. */
export function parseHHMM(value) {
  if (typeof value !== 'string' || !HHMM_RE.test(value.trim())) return null;
  const [h, m] = value.trim().split(':').map(Number);
  return h * 60 + m;
}

/** Office hours for a site, with defaults for missing values. */
export function officeHoursForSite(site) {
  const out = { ...DEFAULT_OFFICE_HOURS };
  for (const key of Object.keys(DEFAULT_OFFICE_HOURS)) {
    if (site && parseHHMM(site[key]) !== null) out[key] = site[key].trim();
  }
  return out;
}

function minutesFrom(site, key) {
  const hhmm = officeHoursForSite(site)[key];
  const minutes = parseHHMM(hhmm);
  return minutes === null ? 0 : minutes;
}

/** Minutes since midnight in IST (UTC+5:30) for the given instant. */
export function istMinutesOfDay(date = new Date()) {
  const utcMinutes = date.getUTCHours() * 60 + date.getUTCMinutes();
  return (utcMinutes + IST_OFFSET_MINUTES) % MINUTES_PER_DAY;
}

/** True when the instant falls inside the site's daily lunch break (default 1:45 PM – 2:30 PM IST). */
export function isLunchBreak(date = new Date(), site = null) {
  const minutes = istMinutesOfDay(date);
  return minutes >= minutesFrom(site, 'lunch_start_time') && minutes < minutesFrom(site, 'lunch_end_time');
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
  if (isLunchBreak(at, site)) return { logged: false, reason: 'LUNCH_BREAK' };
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

/** Minutes late for a punch-in (0 if on time). Uses the site's late-after time, or 10:20 AM IST. */
export function punchInLateMinutes(date = new Date(), site = null) {
  const minutes = istMinutesOfDay(date);
  return Math.max(0, minutes - minutesFrom(site, 'late_after_time'));
}

/** Minutes of overtime for a punch-out (0 if within margin). Uses the site's overtime-after time, or 7:30 PM IST. */
export function punchOutOvertimeMinutes(date = new Date(), site = null) {
  const minutes = istMinutesOfDay(date);
  return Math.max(0, minutes - minutesFrom(site, 'overtime_after_time'));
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

export async function logGeofenceAlert({ userId, siteId, lat, lng, distanceMeters, allowedRadius, reason, gpsAccuracy, companyId }) {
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
export const MAX_PLAUSIBLE_SPEED_KMH = 250;
export const MIN_JUMP_DISTANCE_METERS = 500;

/**
 * Fake-GPS / location-jump check: compares this position with the user's last
 * stored ping. A move that needs more than 250 km/h over at least 500 m is not
 * physically possible, so it is treated as a spoofed location.
 */
export async function detectLocationJump(userId, lat, lng, at = new Date()) {
  try {
    const { data: last, error } = await supabase
      .from('location_pings')
      .select('lat, lng, recorded_at')
      .eq('user_id', userId)
      .lte('recorded_at', at.toISOString())
      .order('recorded_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (!last) return { suspicious: false };
    const prevAt = new Date(last.recorded_at);
    const seconds = (at.getTime() - prevAt.getTime()) / 1000;
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 6 * 3600) return { suspicious: false };
    const distance = calculateHaversineDistance(Number(last.lat), Number(last.lng), lat, lng);
    if (!Number.isFinite(distance) || distance < MIN_JUMP_DISTANCE_METERS) return { suspicious: false };
    const speedKmh = distance / 1000 / (seconds / 3600);
    if (speedKmh <= MAX_PLAUSIBLE_SPEED_KMH) return { suspicious: false };
    return {
      suspicious: true,
      distance_meters: round(distance, 1),
      speed_kmh: round(speedKmh, 1),
      seconds: Math.round(seconds),
    };
  } catch (err) {
    console.warn('[attendance-core] jump check failed:', err?.message || err);
    return { suspicious: false };
  }
}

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

  // Location-jump check (fake GPS apps that move the phone instantly).
  const jump = await detectLocationJump(user.id, gps.lat, gps.lng, new Date());
  if (jump.suspicious) {
    await logGeofenceAlert({
      userId: user.id,
      siteId: site?.id ?? null,
      lat: gps.lat,
      lng: gps.lng,
      distanceMeters: jump.distance_meters,
      allowedRadius: site?.allowed_radius_meters ?? null,
      reason: 'LOCATION_JUMP',
      gpsAccuracy: gps.accuracy,
      companyId,
    });
    return {
      ok: false,
      status: 403,
      body: {
        error: 'LOCATION_SPOOF_SUSPECTED',
        message: 'This location jumped too far, too fast. Turn off fake GPS apps and try again.',
        distance_meters: jump.distance_meters,
        speed_kmh: jump.speed_kmh,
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

// ── 2:00 PM absent rule ───────────────────────────────────────────────────────
// On a working day (Monday–Saturday, not a company holiday), an active employee
// who has not punched in by 2:00 PM IST is marked absent (status ABSENT).
export const ABSENT_CUTOFF_MINUTES = 14 * 60; // 2:00 PM IST

/** Calendar date (YYYY-MM-DD) in IST for the given instant. */
export function istDateOf(date = new Date()) {
  return new Date(date.getTime() + IST_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/** Day of week (0 = Sunday) in IST. */
export function istWeekday(date = new Date()) {
  return new Date(date.getTime() + IST_OFFSET_MINUTES * 60_000).getUTCDay();
}

/** Monday–Saturday are working days. */
export function isWorkday(date = new Date()) {
  return WORKDAY_NUMBERS.includes(istWeekday(date));
}

/** True from 2:00 PM IST onward. */
export function isPastAbsentCutoff(date = new Date()) {
  return istMinutesOfDay(date) >= ABSENT_CUTOFF_MINUTES;
}

/**
 * Decides who is absent for the given day.
 * Before 2:00 PM the missing employees are only "not punched in yet".
 * From 2:00 PM onward they are marked absent.
 * Returns { date, marked, reason, absent, not_punched_in }.
 */
export function computeAbsentState({ employees = [], presentUserIds = [], now = new Date(), holidayDates = [] } = {}) {
  const date = istDateOf(now);
  const active = employees.filter((u) => u && u.is_active !== false);
  const present = presentUserIds instanceof Set ? presentUserIds : new Set(presentUserIds || []);
  const missing = active.filter((u) => !present.has(u.id));
  if (!isWorkday(now)) return { date, marked: false, reason: 'WEEKEND', absent: [], not_punched_in: [] };
  if ((holidayDates || []).map((d) => String(d).slice(0, 10)).includes(date)) {
    return { date, marked: false, reason: 'HOLIDAY', absent: [], not_punched_in: [] };
  }
  if (!isPastAbsentCutoff(now)) return { date, marked: false, reason: 'BEFORE_CUTOFF', absent: [], not_punched_in: missing };
  return { date, marked: true, reason: 'PAST_CUTOFF', absent: missing, not_punched_in: missing };
}
