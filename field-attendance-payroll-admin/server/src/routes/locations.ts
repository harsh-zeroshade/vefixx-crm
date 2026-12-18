// HTTP fallback for location pings (the primary realtime path is Socket.io `location:update`).
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler, authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';

export const locationsRouter = Router();

const schema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  battery: z.coerce.number().min(0).max(100).optional().nullable(),
  accuracy: z.coerce.number().min(0).optional().nullable(),
  is_mocked: z.union([z.boolean(), z.string(), z.number()]).optional(),
  timestamp: z.union([z.string(), z.number()]).optional().nullable(),
});

locationsRouter.post(
  '/ping',
  authenticate,
  requireRole('EMPLOYEE'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
      return;
    }
    const input = parsed.data;
    if (input.is_mocked === true || input.is_mocked === 'true') {
      res.status(403).json({ error: 'MOCKED_LOCATION', message: 'Mocked GPS pings are rejected' });
      return;
    }
    const activeRes = await query('SELECT id FROM attendance_logs WHERE user_id = $1 AND status = \'PUNCHED_IN\' ORDER BY punch_in_time DESC LIMIT 1', [req.user!.id]);
    if (!activeRes.rows.length) {
      res.status(409).json({ error: 'NO_ACTIVE_SHIFT', message: 'Location pings are only accepted while punched in' });
      return;
    }
    const tsValue = input.timestamp === null || input.timestamp === undefined ? NaN : new Date(input.timestamp).getTime();
    const recordedAt = Number.isNaN(tsValue) ? new Date().toISOString() : new Date(tsValue).toISOString();
    const inserted = await query(
      `INSERT INTO location_pings (user_id, attendance_log_id, lat, lng, battery, accuracy, is_mocked, recorded_at) VALUES ($1,$2,$3,$4,$5,$6,FALSE,$7) RETURNING *`,
      [req.user!.id, activeRes.rows[0].id, input.lat, input.lng, input.battery ?? null, input.accuracy ?? null, recordedAt]
    );
    res.status(201).json({ ok: true, ping: inserted.rows[0] });
  })
);
