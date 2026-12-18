// HTTP ingestion for field-device location pings (the serverless equivalent of Socket.io location:update).
import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { getActiveShift, parseBool } from '../../lib/api/attendance-core.js';

const schema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  battery: z.coerce.number().min(0).max(100).optional().nullable(),
  accuracy: z.coerce.number().min(0).optional().nullable(),
  is_mocked: z.union([z.boolean(), z.string(), z.number()]).optional(),
  timestamp: z.union([z.string(), z.number()]).optional().nullable(),
});

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE']);
    if (!user) return;

    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
    const input = parsed.data;
    if (parseBool(input.is_mocked)) return sendError(res, 403, 'MOCKED_LOCATION', { message: 'Mocked GPS pings are rejected' });

    const active = await getActiveShift(user.id);
    if (!active) return sendError(res, 409, 'NO_ACTIVE_SHIFT', { message: 'Location pings are only accepted while punched in' });

    let recordedAt = new Date().toISOString();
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

    return res.status(201).json({ ok: true, ping });
  } catch (err) {
    console.error('[locations/ping] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
