// Admin-only field-device simulator: generates real location pings / punch attempts for demo & QA.
// It writes to location_pings and runs the exact same geofence validation used by punch-in.
import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { evaluatePunchAttempt, isLunchBreak, maybeLogOutsideAlert } from '../../lib/api/attendance-core.js';
import { offsetCoordinate, calculateHaversineDistance, round } from '../../lib/api/geo.js';

const schema = z.object({
  user_id: z.coerce.number().int().positive(),
  mode: z.enum(['inside', 'outside', 'attempt_outside', 'attempt_mocked', 'attempt_low_accuracy']),
});

function randomBetween(min, max) {
  return min + Math.random() * (max - min);
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
    const { user_id, mode } = parsed.data;

    const [activeRes, userRes] = await Promise.all([
      supabase.from('attendance_logs').select('*').eq('user_id', user_id).eq('company_id', cid).eq('status', 'PUNCHED_IN').order('punch_in_time', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('users').select('*').eq('id', user_id).eq('company_id', cid).maybeSingle(),
    ]);
    if (activeRes.error) throw activeRes.error;
    if (userRes.error) throw userRes.error;
    const activeLog = activeRes.data;
    const user = userRes.data;
    if (!user || user.role !== 'EMPLOYEE') return sendError(res, 404, 'EMPLOYEE_NOT_FOUND', { message: 'Employee not found' });
    if (!activeLog) return sendError(res, 409, 'NO_ACTIVE_SHIFT', { message: 'Employee is not currently punched in.' });

    const { data: site, error: siteErr } = await supabase.from('geofence_sites').select('*').eq('id', activeLog.site_id).maybeSingle();
    if (siteErr) throw siteErr;
    if (!site) return sendError(res, 400, 'NO_SITE_ASSIGNED', { message: 'Active shift has no geofence site' });

    const siteLat = Number(site.latitude);
    const siteLng = Number(site.longitude);
    const radius = Number(site.allowed_radius_meters);

    const { data: lastPing } = await supabase
      .from('location_pings')
      .select('*')
      .eq('attendance_log_id', activeLog.id)
      .order('recorded_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const baseLat = lastPing ? Number(lastPing.lat) : Number(activeLog.punch_in_lat);
    const baseLng = lastPing ? Number(lastPing.lng) : Number(activeLog.punch_in_lng);
    const battery = Math.max(6, (lastPing?.battery ?? 94) - Math.floor(randomBetween(0, 3)));

    if (mode === 'inside' || mode === 'outside') {
      let next;
      if (mode === 'inside') {
        next = offsetCoordinate(baseLat, baseLng, randomBetween(12, 45), randomBetween(0, 360));
        if (calculateHaversineDistance(next.lat, next.lng, siteLat, siteLng) > radius * 0.82) {
          next = offsetCoordinate(siteLat, siteLng, randomBetween(radius * 0.15, radius * 0.6), randomBetween(0, 360));
        }
      } else {
        next = offsetCoordinate(siteLat, siteLng, radius * randomBetween(1.12, 1.55), randomBetween(0, 360));
      }
      const lat = round(next.lat, 6);
      const lng = round(next.lng, 6);
      const { data: ping, error } = await supabase
        .from('location_pings')
        .insert({
          user_id,
          attendance_log_id: activeLog.id,
          lat,
          lng,
          battery,
          accuracy: round(randomBetween(4, 14), 1),
          is_mocked: false,
          recorded_at: new Date().toISOString(),
        })
        .select('*')
        .single();
      if (error) throw error;
      const distance = round(calculateHaversineDistance(lat, lng, siteLat, siteLng), 1);
      const outside = distance > radius;
      const lunchBreak = isLunchBreak();
      const alert = outside
        ? await maybeLogOutsideAlert({
            user,
            site,
            lat,
            lng,
            distanceMeters: distance,
            allowedRadius: radius,
            gpsAccuracy: 8,
            companyId: activeLog.company_id ?? cid,
          })
        : { logged: false };
      return res.status(201).json({
        simulated: true,
        mode,
        ping,
        distance_meters: distance,
        allowed_radius: radius,
        outside_geofence: outside && !lunchBreak,
        lunch_break: lunchBreak,
        alert_logged: Boolean(alert.logged),
      });
    }

    // Punch-attempt simulations run the real geofence validation (and log real alerts)
    let gps;
    if (mode === 'attempt_outside') {
      const p = offsetCoordinate(siteLat, siteLng, radius * randomBetween(1.25, 1.7), randomBetween(0, 360));
      gps = { lat: round(p.lat, 6), lng: round(p.lng, 6), accuracy: round(randomBetween(5, 12), 1), isMocked: false };
    } else if (mode === 'attempt_mocked') {
      const p = offsetCoordinate(siteLat, siteLng, radius * 0.4, randomBetween(0, 360));
      gps = { lat: round(p.lat, 6), lng: round(p.lng, 6), accuracy: 6, isMocked: true };
    } else {
      const p = offsetCoordinate(siteLat, siteLng, radius * 0.4, randomBetween(0, 360));
      gps = { lat: round(p.lat, 6), lng: round(p.lng, 6), accuracy: round(randomBetween(55, 140), 1), isMocked: false };
    }
    const evaluation = await evaluatePunchAttempt({ user, site, gps });
    return res.status(200).json({
      simulated: true,
      mode,
      rejected: !evaluation.ok,
      status_code: evaluation.ok ? 200 : evaluation.status,
      response: evaluation.ok ? { ok: true, distance_meters: evaluation.distance_meters } : evaluation.body,
      gps,
    });
  } catch (err) {
    console.error('[admin/simulate-ping] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
