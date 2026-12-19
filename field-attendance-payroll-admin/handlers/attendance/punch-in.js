import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { parseRequest, extractSelfieBuffer } from '../../lib/api/multipart.js';
import { validateGpsPayload, evaluatePunchAttempt, getActiveShift } from '../../lib/api/attendance-core.js';
import { watermarkSelfie, uploadSelfie } from '../../lib/api/watermark.js';
import { todayDateString } from '../../lib/api/salary.js';
import { round } from '../../lib/api/geo.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE']);
    if (!user) return;

    const { fields, file, fileTooLarge, debug } = await parseRequest(req);
    if (fileTooLarge) return sendError(res, 413, 'SELFIE_TOO_LARGE', { message: 'Selfie must be smaller than 6 MB', debug });

    const gps = validateGpsPayload(fields);
    if (gps.error) return sendError(res, gps.status, gps.error, { message: gps.message });

    const selfieBuffer = extractSelfieBuffer(fields, file);
    if (!selfieBuffer || selfieBuffer.length < 100) {
      return sendError(res, 400, 'SELFIE_REQUIRED', { message: 'A selfie image is required (multipart field "selfie")', debug, fieldKeys: fields ? Object.keys(fields) : null });
    }

    let site = null;
    if (user.site_id) {
      const { data, error } = await supabase.from('geofence_sites').select('*').eq('id', user.site_id).maybeSingle();
      if (error) throw error;
      site = data || null;
    }

    // Security rules: mocked GPS -> 403, accuracy > 40 m -> 400, outside radius -> 403 OUT_OF_GEOFENCE
    const evaluation = await evaluatePunchAttempt({ user, site, gps });
    if (!evaluation.ok) return res.status(evaluation.status).json(evaluation.body);

    // Prevent double punch-ins without an active punch-out
    const active = await getActiveShift(user.id);
    if (active) {
      return sendError(res, 409, 'ALREADY_PUNCHED_IN', {
        message: 'You already have an active punch-in. Punch out before starting a new shift.',
        active_shift_id: active.id,
        punch_in_time: active.punch_in_time,
      });
    }

    const now = new Date();
    const processed = await watermarkSelfie(selfieBuffer, {
      employeeName: user.full_name,
      siteName: site.name,
      lat: gps.lat,
      lng: gps.lng,
      timestamp: now,
    });
    const selfieUrl = await uploadSelfie(processed.buffer, { userId: user.id, kind: 'in' });

    const { data: log, error: insertErr } = await supabase
      .from('attendance_logs')
      .insert({
        user_id: user.id,
        site_id: site.id,
        work_date: todayDateString(now),
        status: 'PUNCHED_IN',
        punch_in_time: now.toISOString(),
        punch_in_lat: gps.lat,
        punch_in_lng: gps.lng,
        punch_in_distance_meters: evaluation.distance_meters,
        punch_in_accuracy: round(gps.accuracy, 2),
        punch_in_selfie_url: selfieUrl,
        break_hours: 0,
      })
      .select('*')
      .single();
    if (insertErr) throw insertErr;

    return res.status(201).json({
      message: 'PUNCH_IN_SUCCESS',
      attendance: log,
      distance_meters: evaluation.distance_meters,
      allowed_radius: evaluation.allowed_radius,
      selfie_url: selfieUrl,
      watermarked: processed.watermarked,
      site: {
        id: site.id,
        name: site.name,
        latitude: Number(site.latitude),
        longitude: Number(site.longitude),
        allowed_radius_meters: Number(site.allowed_radius_meters),
      },
    });
  } catch (err) {
    console.error('[attendance/punch-in] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
