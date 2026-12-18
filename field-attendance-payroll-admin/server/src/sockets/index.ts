// Socket.io: JWT-authenticated realtime channel.
// Employees emit `location:update`; the server stores it in location_pings and broadcasts `admin:staff_location` to admins.
import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import { config } from '../config.js';
import { query } from '../db.js';
import { calculateHaversineDistance, round } from '../utils/geo.js';
import { verifyToken, type Role } from '../middleware/auth.js';

interface SocketUser {
  id: number;
  role: Role;
  email: string;
  name: string;
}

interface AuthedSocket extends Socket {
  data: { user?: SocketUser };
}

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  battery: z.number().min(0).max(100).optional().nullable(),
  accuracy: z.number().min(0).optional().nullable(),
  // Accept ISO strings and epoch milliseconds (mobile app sends Date.now()).
  timestamp: z.union([z.string(), z.number()]).optional().nullable(),
  is_mocked: z.boolean().optional(),
});

export function attachSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, { cors: { origin: config.corsOrigin } });

  // Authenticate every Socket.io connection with the same JWT used by the REST API.
  io.use((socket, next) => {
    const authToken = socket.handshake.auth?.token as string | undefined;
    const headerToken = (socket.handshake.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const token = authToken || headerToken;
    if (!token) {
      next(new Error('UNAUTHORIZED: missing JWT'));
      return;
    }
    try {
      const payload = verifyToken(token);
      (socket as AuthedSocket).data.user = { id: Number(payload.sub), role: payload.role, email: payload.email, name: payload.name };
      next();
    } catch {
      next(new Error('INVALID_TOKEN: JWT verification failed'));
    }
  });

  io.on('connection', (rawSocket) => {
    const socket = rawSocket as AuthedSocket;
    const user = socket.data.user!;

    if (user.role === 'ADMIN') {
      socket.join('admins');
      socket.emit('admin:connected', { message: 'Subscribed to admin:staff_location broadcasts' });
      return;
    }

    // EMPLOYEE: accept location:update({ lat, lng, battery, timestamp })
    socket.on('location:update', async (payload: unknown, ack?: (response: unknown) => void) => {
      try {
        const parsed = locationSchema.safeParse(payload);
        if (!parsed.success) {
          ack?.({ ok: false, error: 'VALIDATION_ERROR', details: parsed.error.issues });
          return;
        }
        const input = parsed.data;
        if (input.is_mocked) {
          ack?.({ ok: false, error: 'MOCKED_LOCATION' });
          return;
        }
        const activeRes = await query('SELECT * FROM attendance_logs WHERE user_id = $1 AND status = \'PUNCHED_IN\' ORDER BY punch_in_time DESC LIMIT 1', [user.id]);
        const log = activeRes.rows[0];
        if (!log) {
          ack?.({ ok: false, error: 'NO_ACTIVE_SHIFT', message: 'Punch in before sending location updates' });
          return;
        }
        const tsValue = input.timestamp === null || input.timestamp === undefined ? NaN : new Date(input.timestamp).getTime();
        const recordedAt = Number.isNaN(tsValue) ? new Date().toISOString() : new Date(tsValue).toISOString();
        const inserted = await query(
          `INSERT INTO location_pings (user_id, attendance_log_id, lat, lng, battery, accuracy, is_mocked, recorded_at) VALUES ($1,$2,$3,$4,$5,$6,FALSE,$7) RETURNING *`,
          [user.id, log.id, input.lat, input.lng, input.battery ?? null, input.accuracy ?? null, recordedAt]
        );
        const siteRes = log.site_id ? await query('SELECT * FROM geofence_sites WHERE id = $1', [log.site_id]) : { rows: [] as Record<string, unknown>[] };
        const site = siteRes.rows[0];
        const distance = site ? calculateHaversineDistance(input.lat, input.lng, Number(site.latitude), Number(site.longitude)) : null;
        const broadcast = {
          type: 'location:update',
          employee: { id: user.id, full_name: user.name },
          attendance_log_id: log.id,
          site: site ? { id: site.id, name: site.name, latitude: Number(site.latitude), longitude: Number(site.longitude), allowed_radius_meters: Number(site.allowed_radius_meters) } : null,
          lat: input.lat,
          lng: input.lng,
          battery: input.battery ?? null,
          accuracy: input.accuracy ?? null,
          timestamp: recordedAt,
          distance_from_site_meters: distance === null ? null : round(distance, 1),
          outside_geofence: site && distance !== null ? distance > Number(site.allowed_radius_meters) : false,
        };
        io.to('admins').emit('admin:staff_location', broadcast);
        ack?.({ ok: true, ping: inserted.rows[0], distance_from_site_meters: broadcast.distance_from_site_meters, outside_geofence: broadcast.outside_geofence });
      } catch (err) {
        console.error('[socket] location:update failed:', err);
        ack?.({ ok: false, error: 'INTERNAL_ERROR' });
      }
    });
  });

  return io;
}
