import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { parseRequest, extractSelfieBuffer } from '../../lib/api/multipart.js';
import { validateGpsPayload, evaluatePunchAttempt, getActiveShift, parseNumber, punchOutOvertimeMinutes } from '../../lib/api/attendance-core.js';
import { watermarkSelfie, uploadSelfie } from '../../lib/api/watermark.js';
import { computeSalaryBreakdown } from '../../lib/api/salary.js';
import { round } from '../../lib/api/geo.js';
import { verifyFaceSelfie } from '../../lib/api/face.js';
import { enforceRateLimit } from '../../lib/api/rateLimit.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE']);
    if (!user) return;

    if (!(await enforceRateLimit(req, res, `punch-out:${user.id}`, { windowMs: 60_000, max: 20, durable: true, message: 'Too many punch attempts. Wait a minute and try again.' }))) return;

    const { fields, file, fileTooLarge } = await parseRequest(req);
    if (fileTooLarge) return sendError(res, 413, 'SELFIE_TOO_LARGE', { message: 'Selfie must be smaller than 6 MB' });

    const gps = validateGpsPayload(fields);
    if (gps.error) return sendError(res, gps.status, gps.error, { message: gps.message });

    const breakRaw = fields.break_hours === undefined || fields.break_hours === '' ? 0 : parseNumber(fields.break_hours);
    if (!Number.isFinite(breakRaw) || breakRaw < 0 || breakRaw > 12) {
      return sendError(res, 400, 'INVALID_BREAK_HOURS', { message: 'break_hours must be a number between 0 and 12' });
    }
    const breakHours = round(breakRaw, 2);

    const active = await getActiveShift(user.id);
    if (!active) {
      return sendError(res, 404, 'NO_ACTIVE_SHIFT', { message: 'No active punch-in found. Punch in before punching out.' });
    }

    let site = null;
    if (active.site_id) {
      const { data, error } = await supabase.from('geofence_sites').select('*').eq('id', active.site_id).maybeSingle();
      if (error) throw error;
      site = data || null;
    }

    const evaluation = await evaluatePunchAttempt({ user, site, gps });
    if (!evaluation.ok) return res.status(evaluation.status).json(evaluation.body);

    const selfieBuffer = extractSelfieBuffer(fields, file);
    if (!selfieBuffer || selfieBuffer.length < 100) {
      return sendError(res, 400, 'SELFIE_REQUIRED', { message: 'A selfie image is required (multipart field "selfie")' });
    }

    const now = new Date();
    if (now.getTime() <= new Date(active.punch_in_time).getTime()) {
      return sendError(res, 400, 'INVALID_PUNCH_OUT_TIME', { message: 'Punch-out time must be after punch-in time' });
    }

    // Face verification: the selfie must match the employee's enrolled face.
    const face = await verifyFaceSelfie(selfieBuffer, user);
    if (!face.ok) return res.status(face.status).json(face.body);

    const processed = await watermarkSelfie(selfieBuffer, {
      employeeName: user.full_name,
      siteName: site.name,
      lat: gps.lat,
      lng: gps.lng,
      timestamp: now,
    });
    const selfieUrl = await uploadSelfie(processed.buffer, { userId: user.id, kind: 'out' });

    // Salary math: net_working_hours = (punch_out - punch_in) - break_hours
    // hourly_rate = monthly_base_salary / (working_days_in_month * standard_shift_hours)
    // daily_earned_salary = net_working_hours * hourly_rate
    const breakdown = computeSalaryBreakdown({
      monthlyBaseSalary: Number(user.monthly_base_salary) || 0,
      standardShiftHours: Number(user.standard_shift_hours) || 8,
      punchInTime: active.punch_in_time,
      punchOutTime: now,
      breakHours,
    });

    const { data: updated, error: updateErr } = await supabase
      .from('attendance_logs')
      .update({
        status: 'COMPLETED',
        punch_out_time: now.toISOString(),
        punch_out_lat: gps.lat,
        punch_out_lng: gps.lng,
        punch_out_distance_meters: evaluation.distance_meters,
        punch_out_accuracy: round(gps.accuracy, 2),
        punch_out_selfie_url: selfieUrl,
        punch_out_face_verified: true,
        punch_out_face_score: face.distance,
        punch_out_overtime_minutes: punchOutOvertimeMinutes(now, site),
        break_hours: breakdown.break_hours,
        net_working_hours: breakdown.net_working_hours,
        hourly_rate: breakdown.hourly_rate,
        daily_earned_salary: breakdown.daily_earned_salary,
      })
      .eq('id', active.id)
      .select('*')
      .single();
    if (updateErr) throw updateErr;

    return res.status(200).json({
      message: 'PUNCH_OUT_SUCCESS',
      attendance: updated,
      breakdown: {
        ...breakdown,
        gross_hours: round((now.getTime() - new Date(active.punch_in_time).getTime()) / 3600000, 3),
        monthly_base_salary: Number(user.monthly_base_salary) || 0,
        standard_shift_hours: Number(user.standard_shift_hours) || 8,
      },
      distance_meters: evaluation.distance_meters,
      allowed_radius: evaluation.allowed_radius,
      selfie_url: selfieUrl,
      watermarked: processed.watermarked,
      face_verified: true,
      face_match_distance: face.distance,
    });
  } catch (err) {
    console.error('[attendance/punch-out] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
