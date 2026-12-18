// POST /api/attendance/punch-in and /punch-out — multipart/form-data (selfie + GPS).
import { Router, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { query } from '../db.js';
import { config } from '../config.js';
import { asyncHandler, authenticate, requireRole, type AuthedRequest, type AuthUser } from '../middleware/auth.js';
import { calculateHaversineDistance, round } from '../utils/geo.js';
import { computeSalaryBreakdown, todayDateString } from '../utils/salary.js';
import { processSelfie } from '../utils/watermark.js';

export const attendanceRouter = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 6 * 1024 * 1024 } });
// Accept both 'selfie' (REST) and 'image' (mobile app) as the multipart field name
const uploadAny = multer({ storage: multer.memoryStorage(), limits: { fileSize: 6 * 1024 * 1024 } }).any();

const gpsSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  // Accept both 'accuracy' (mobile app) and 'gps_accuracy' (direct API callers)
  gps_accuracy: z.coerce.number().min(0).optional(),
  accuracy: z.coerce.number().min(0).optional(),
  is_mocked: z.union([z.boolean(), z.string(), z.number()]).optional(),
  battery: z.coerce.number().min(0).max(100).optional(),
});

interface SiteRow {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  allowed_radius_meters: number;
}

function isTruthy(value: unknown): boolean {
  return value === true || value === 'true' || value === '1' || value === 1;
}

async function logAlert(input: { userId: number; siteId: number | null; lat: number; lng: number; distance: number | null; allowedRadius: number | null; reason: string; accuracy: number }) {
  await query(
    `INSERT INTO geofence_alerts (user_id, site_id, lat, lng, distance_meters, allowed_radius, reason, gps_accuracy) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [input.userId, input.siteId, input.lat, input.lng, input.distance, input.allowedRadius, input.reason, input.accuracy]
  );
}

/**
 * Strict validation order:
 *   1. is_mocked === true         -> 403 MOCKED_LOCATION
 *   2. gps_accuracy > 40 m        -> 400 GPS_ACCURACY_TOO_LOW
 *   3. no assigned site           -> 400 NO_SITE_ASSIGNED
 *   4. distance > allowed_radius  -> 403 { error: 'OUT_OF_GEOFENCE', distance_meters, allowed_radius }
 */
async function evaluatePunchAttempt(user: AuthUser, site: SiteRow | null, gps: { lat: number; lng: number; accuracy: number; isMocked: boolean }, res: Response): Promise<{ distance: number; allowedRadius: number } | null> {
  const distance = site ? round(calculateHaversineDistance(gps.lat, gps.lng, Number(site.latitude), Number(site.longitude)), 2) : null;

  if (gps.isMocked) {
    await logAlert({ userId: user.id, siteId: site?.id ?? null, lat: gps.lat, lng: gps.lng, distance, allowedRadius: site?.allowed_radius_meters ?? null, reason: 'MOCKED_LOCATION', accuracy: gps.accuracy });
    res.status(403).json({ error: 'MOCKED_LOCATION', message: 'Mocked / spoofed GPS detected. Disable mock-location apps and try again.' });
    return null;
  }

  if (gps.accuracy > config.maxGpsAccuracyMeters) {
    await logAlert({ userId: user.id, siteId: site?.id ?? null, lat: gps.lat, lng: gps.lng, distance, allowedRadius: site?.allowed_radius_meters ?? null, reason: 'LOW_GPS_ACCURACY', accuracy: gps.accuracy });
    res.status(400).json({ error: 'GPS_ACCURACY_TOO_LOW', message: `GPS accuracy is ${round(gps.accuracy, 1)} m; it must be ${config.maxGpsAccuracyMeters} m or better.`, gps_accuracy: round(gps.accuracy, 2), max_allowed: config.maxGpsAccuracyMeters });
    return null;
  }

  if (!site) {
    res.status(400).json({ error: 'NO_SITE_ASSIGNED', message: 'No geofence site is assigned to this employee.' });
    return null;
  }

  const allowedRadius = Number(site.allowed_radius_meters);
  if (distance! > allowedRadius) {
    await logAlert({ userId: user.id, siteId: site.id, lat: gps.lat, lng: gps.lng, distance, allowedRadius, reason: 'OUT_OF_GEOFENCE', accuracy: gps.accuracy });
    res.status(403).json({ error: 'OUT_OF_GEOFENCE', distance_meters: distance, allowed_radius: allowedRadius, message: `You are ${Math.round(distance!)} m from ${site.name}; the allowed radius is ${allowedRadius} m.` });
    return null;
  }

  return { distance: distance!, allowedRadius };
}

function parseGps(body: Record<string, unknown>) {
  const parsed = gpsSchema.safeParse(body);
  if (!parsed.success) return { error: parsed.error.issues } as const;
  // Accept 'accuracy' (mobile app field name) or 'gps_accuracy' (REST API field name)
  const accuracyRaw = parsed.data.gps_accuracy ?? parsed.data.accuracy;
  if (accuracyRaw === undefined || accuracyRaw === null) {
    return { error: [{ message: 'accuracy or gps_accuracy is required' }] } as const;
  }
  return {
    lat: parsed.data.lat,
    lng: parsed.data.lng,
    accuracy: accuracyRaw,
    isMocked: isTruthy(parsed.data.is_mocked),
  } as const;
}

// POST /api/attendance/punch-in
attendanceRouter.post(
  '/punch-in',
  authenticate,
  requireRole('EMPLOYEE'),
  uploadAny,
  asyncHandler(async (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const gps = parseGps(body);
    if ('error' in gps) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: gps.error });
      return;
    }
    // Accept 'selfie' (REST) or 'image' (mobile app) field name
    const files = (req as any).files as Express.Multer.File[] | undefined;
    const file = (req as any).file ?? files?.find((f) => f.fieldname === 'selfie' || f.fieldname === 'image');
    if (!file || file.buffer.length < 100) {
      res.status(400).json({ error: 'SELFIE_REQUIRED', message: 'A selfie image is required (multipart field "selfie" or "image")' });
      return;
    }

    let site: SiteRow | null = null;
    if (user.site_id) {
      const siteRes = await query<SiteRow>('SELECT * FROM geofence_sites WHERE id = $1', [user.site_id]);
      site = siteRes.rows[0] ?? null;
    }

    const evaluation = await evaluatePunchAttempt(user, site, gps, res);
    if (!evaluation) return;

    // Prevent double punch-ins without an active punch-out
    const activeRes = await query('SELECT id, punch_in_time FROM attendance_logs WHERE user_id = $1 AND status = \'PUNCHED_IN\' LIMIT 1', [user.id]);
    if (activeRes.rows.length) {
      res.status(409).json({ error: 'ALREADY_PUNCHED_IN', message: 'You already have an active punch-in. Punch out before starting a new shift.', active_shift_id: activeRes.rows[0].id, punch_in_time: activeRes.rows[0].punch_in_time });
      return;
    }

    const now = new Date();
    const selfie = await processSelfie(file.buffer, {
      userId: user.id,
      kind: 'in',
      employeeName: user.full_name,
      siteName: site!.name,
      lat: gps.lat,
      lng: gps.lng,
      timestamp: now,
    });

    const inserted = await query(
      `INSERT INTO attendance_logs (user_id, site_id, work_date, status, punch_in_time, punch_in_lat, punch_in_lng, punch_in_distance_meters, punch_in_accuracy, punch_in_selfie_url, break_hours)
       VALUES ($1,$2,$3,'PUNCHED_IN',$4,$5,$6,$7,$8,$9,0) RETURNING *`,
      [user.id, site!.id, todayDateString(now), now.toISOString(), gps.lat, gps.lng, evaluation.distance, round(gps.accuracy, 2), selfie.url]
    );

    res.status(201).json({
      message: 'PUNCH_IN_SUCCESS',
      attendance: inserted.rows[0],
      distance_meters: evaluation.distance,
      allowed_radius: evaluation.allowedRadius,
      selfie_url: selfie.url,
      site: { id: site!.id, name: site!.name, latitude: Number(site!.latitude), longitude: Number(site!.longitude), allowed_radius_meters: evaluation.allowedRadius },
    });
  })
);

// POST /api/attendance/punch-out
attendanceRouter.post(
  '/punch-out',
  authenticate,
  requireRole('EMPLOYEE'),
  uploadAny,
  asyncHandler(async (req: AuthedRequest, res) => {
    const user = req.user!;
    const body = req.body as Record<string, unknown>;
    const gps = parseGps(body);
    if ('error' in gps) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: gps.error });
      return;
    }
    const breakHours = body.break_hours === undefined || body.break_hours === '' ? 0 : Number(body.break_hours);
    if (!Number.isFinite(breakHours) || breakHours < 0 || breakHours > 12) {
      res.status(400).json({ error: 'INVALID_BREAK_HOURS', message: 'break_hours must be a number between 0 and 12' });
      return;
    }

    const activeRes = await query('SELECT * FROM attendance_logs WHERE user_id = $1 AND status = \'PUNCHED_IN\' ORDER BY punch_in_time DESC LIMIT 1', [user.id]);
    const active = activeRes.rows[0];
    if (!active) {
      res.status(404).json({ error: 'NOT_PUNCHED_IN', message: 'No active punch-in found. Punch in before punching out.' });
      return;
    }

    let site: SiteRow | null = null;
    if (active.site_id) {
      const siteRes = await query<SiteRow>('SELECT * FROM geofence_sites WHERE id = $1', [active.site_id]);
      site = siteRes.rows[0] ?? null;
    }

    const evaluation = await evaluatePunchAttempt(user, site, gps, res);
    if (!evaluation) return;

    // Accept 'selfie' (REST) or 'image' (mobile app) field name
    const files2 = (req as any).files as Express.Multer.File[] | undefined;
    const file2 = (req as any).file ?? files2?.find((f) => f.fieldname === 'selfie' || f.fieldname === 'image');
    if (!file2 || file2.buffer.length < 100) {
      res.status(400).json({ error: 'SELFIE_REQUIRED', message: 'A selfie image is required (multipart field "selfie" or "image")' });
      return;
    }

    const now = new Date();
    if (now.getTime() <= new Date(active.punch_in_time).getTime()) {
      res.status(400).json({ error: 'INVALID_PUNCH_OUT_TIME', message: 'Punch-out time must be after punch-in time' });
      return;
    }

    const selfie = await processSelfie(file2.buffer, {
      userId: user.id,
      kind: 'out',
      employeeName: user.full_name,
      siteName: site!.name,
      lat: gps.lat,
      lng: gps.lng,
      timestamp: now,
    });

    // net_working_hours = (punch_out_time - punch_in_time) - break_hours
    // hourly_rate = monthly_base_salary / (working_days_in_month * standard_shift_hours)
    // daily_earned_salary = net_working_hours * hourly_rate
    const breakdown = computeSalaryBreakdown({
      monthlyBaseSalary: user.monthly_base_salary,
      standardShiftHours: user.standard_shift_hours,
      punchInTime: active.punch_in_time,
      punchOutTime: now,
      breakHours,
    });

    const updated = await query(
      `UPDATE attendance_logs SET status = 'COMPLETED', punch_out_time = $1, punch_out_lat = $2, punch_out_lng = $3,
         punch_out_distance_meters = $4, punch_out_accuracy = $5, punch_out_selfie_url = $6, break_hours = $7,
         net_working_hours = $8, hourly_rate = $9, daily_earned_salary = $10
       WHERE id = $11 RETURNING *`,
      [now.toISOString(), gps.lat, gps.lng, evaluation.distance, round(gps.accuracy, 2), selfie.url, breakdown.break_hours, breakdown.net_working_hours, breakdown.hourly_rate, breakdown.daily_earned_salary, active.id]
    );

    res.json({
      message: 'PUNCH_OUT_SUCCESS',
      attendance: updated.rows[0],
      breakdown: { ...breakdown, monthly_base_salary: user.monthly_base_salary, standard_shift_hours: user.standard_shift_hours },
      distance_meters: evaluation.distance,
      allowed_radius: evaluation.allowedRadius,
      selfie_url: selfie.url,
    });
  })
);

// GET /api/attendance/history — returns completed + active records for the authenticated employee
// Response shape is compatible with the mobile app's normalizeHistory() function.
attendanceRouter.get(
  '/history',
  authenticate,
  requireRole('EMPLOYEE', 'ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const user = req.user!;
    const result = await query(
      `SELECT al.*, gs.name AS site_name
       FROM attendance_logs al
       LEFT JOIN geofence_sites gs ON gs.id = al.site_id
       WHERE al.user_id = $1
       ORDER BY al.punch_in_time DESC
       LIMIT 120`,
      [user.id]
    );
    // Normalize to the shape expected by the mobile app's normalizeHistory()
    const records = result.rows.map((row) => ({
      id: String(row.id),
      date: String(row.work_date).slice(0, 10),
      punch_in_at: row.punch_in_time,
      punch_out_at: row.punch_out_time ?? null,
      total_hours: Number(row.net_working_hours) || 0,
      earned_salary: Number(row.daily_earned_salary) || 0,
      site_name: row.site_name ?? null,
      status: row.status === 'PUNCHED_IN' ? 'active' : 'completed',
    }));
    res.json({ success: true, records });
  })
);
