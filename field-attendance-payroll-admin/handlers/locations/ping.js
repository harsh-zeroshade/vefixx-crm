// HTTP ingestion for field-device location pings (the serverless equivalent of Socket.io location:update).
import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { getActiveShift, parseBool, isLunchBreak, maybeLogOutsideAlert, detectLocationJump, logGeofenceAlert } from '../../lib/api/attendance-core.js';
import { calculateHaversineDistance, round } from '../../lib/api/geo.js';
import { checkRateLimit, rateLimitResponse } from '../../lib/api/rateLimit.js';

const schema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  battery: z.coerce.number().min(0).max(100).optional().nullable(),
  accuracy: z.coerce.number().min(0).optional().nullable(),
  is_mocked: z.union([z.boolean(), z.string(), z.number()]).optional(),
  timestamp: z.union([z.string(), z.number()]).optional().nullable(),
});

async function fetchSite(siteId) {
  if (!siteId) return { data: null, error: null };
  return supabase.from('geofence_sites').select('*').eq('id', siteId).maybeSingle();
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE']);
    if (!user) return;

    const limit = checkRateLimit(`ping:${user.id}`, { windowMs: 60_000, max: 120 });
    if (!limit.allowed) return rateLimitResponse(res, limit.retryAfter, 'Too many location updates.');

    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
    const input = parsed.data;
    if (parseBool(input.is_mocked)) return sendError(res, 403, 'MOCKED_LOCATION', { message: 'Mocked GPS pings are rejected' });

    // Active shift, assigned site and the fake-GPS jump check run together.
    const now = new Date();
    const [active, siteRes, jump] = await Promise.all([
      getActiveShift(user.id),
      fetchSite(user.site_id),
      detectLocationJump(user.id, input.lat, input.lng, now),
    ]);
    if (siteRes.error) throw siteRes.error;
    if (!active) return sendError(res, 409, 'NO_ACTIVE_SHIFT', { message: 'Location pings are only accepted while punched in' });

    let site = siteRes.data || null;
    const siteId = active.site_id ?? user.site_id ?? null;
    if (active.site_id && (!site || site.id !== active.site_id)) {
      const fallback = await fetchSite(active.site_id);
      if (fallback.error) throw fallback.error;
      site = fallback.data || site;
    }

    if (jump.suspicious) {
      await logGeofenceAlert({
        userId: user.id,
        siteId: site?.id ?? siteId,
        lat: input.lat,
        lng: input.lng,
        distanceMeters: jump.distance_meters,
        allowedRadius: null,
        reason: 'LOCATION_JUMP',
        gpsAccuracy: input.accuracy ?? null,
        companyId: active.company_id ?? user.company_id ?? null,
      });
      return sendError(res, 403, 'LOCATION_SPOOF_SUSPECTED', {
        message: 'This location jumped too far, too fast. Turn off fake GPS apps and try again.',
        distance_meters: jump.distance_meters,
        speed_kmh: jump.speed_kmh,
      });
    }

    let recordedAt = now.toISOString();
    if (input.timestamp) {
      const t = new Date(input.timestamp);
      if (Number.isFinite(t.getTime())) recordedAt = t.toISOString();
    }

    const { data: ping, error } = await supabase
      .from('location_pings')
      .insert({
        user_id: user.id,
        attendance_log_id: active.id,
        lat: input.lat,
        lng: input.lng,
        battery: input.battery === null || input.battery === undefined ? null : Math.round(input.battery),
        accuracy: input.accuracy ?? null,
        is_mocked: false,
        recorded_at: recordedAt,
      })
      .select('*')
      .single();
    if (error) throw error;

    // Geofence check for live tracking: log an outside-zone alert when the
    // employee leaves the site radius (not during the 1:45–2:30 PM lunch break).
    const lunchBreak = isLunchBreak(now, site);
    let distance = null;
    let allowedRadius = null;
    let outside = false;
    let alert = { logged: false, reason: 'INSIDE' };
    if (site) {
      allowedRadius = Number(site.allowed_radius_meters);
      distance = round(calculateHaversineDistance(input.lat, input.lng, Number(site.latitude), Number(site.longitude)), 1);
      outside = distance > allowedRadius;
      if (outside) {
        alert = await maybeLogOutsideAlert({
          user,
          site,
          lat: input.lat,
          lng: input.lng,
          distanceMeters: distance,
          allowedRadius,
          gpsAccuracy: input.accuracy ?? null,
          companyId: active.company_id ?? user.company_id ?? site.company_id ?? null,
          at: now,
        });
      }
    }

    return res.status(201).json({
      ok: true,
      ping,
      distance_meters: distance,
      allowed_radius: allowedRadius,
      outside_geofence: outside && !lunchBreak,
      lunch_break: lunchBreak,
      alert_logged: Boolean(alert.logged),
    });
  } catch (err) {
    console.error('[locations/ping] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
