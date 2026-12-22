import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { fetchUsersByIds, fetchSitesByIds } from '../../lib/api/enrich.js';
import { calculateHaversineDistance, round } from '../../lib/api/geo.js';
import { todayDateString } from '../../lib/api/salary.js';
import { isLunchBreak } from '../../lib/api/attendance-core.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    const now = new Date();
    const lunchBreak = isLunchBreak(now);
    const startOfToday = `${todayDateString(now)}T00:00:00.000Z`;

    const { data: activeLogs, error: activeErr } = await supabase
      .from('attendance_logs')
      .select('*')
      .eq('status', 'PUNCHED_IN')
      .eq('company_id', cid)
      .order('punch_in_time', { ascending: false });
    if (activeErr) throw activeErr;

    const logs = activeLogs || [];
    if (!logs.length) return res.status(200).json({ active: [], generated_at: now.toISOString() });

    const ids = logs.map((l) => l.id);
    const [users, sites, pingsRes] = await Promise.all([
      fetchUsersByIds(logs.map((l) => l.user_id)),
      fetchSitesByIds(logs.map((l) => l.site_id)),
      supabase.from('location_pings').select('*').in('attendance_log_id', ids).gte('recorded_at', startOfToday).order('recorded_at', { ascending: true }).limit(3000),
    ]);
    if (pingsRes.error) throw pingsRes.error;

    const pingsByLog = new Map();
    for (const ping of pingsRes.data || []) {
      if (!pingsByLog.has(ping.attendance_log_id)) pingsByLog.set(ping.attendance_log_id, []);
      pingsByLog.get(ping.attendance_log_id).push(ping);
    }

    const active = logs.map((log) => {
      const user = users.get(log.user_id);
      const site = log.site_id ? sites.get(log.site_id) : null;
      const pings = pingsByLog.get(log.id) || [];
      const lastPing = pings.length ? pings[pings.length - 1] : null;
      const latestLat = lastPing ? Number(lastPing.lat) : Number(log.punch_in_lat);
      const latestLng = lastPing ? Number(lastPing.lng) : Number(log.punch_in_lng);
      const distance = site ? round(calculateHaversineDistance(latestLat, latestLng, Number(site.latitude), Number(site.longitude)), 1) : null;
      const allowed = site ? Number(site.allowed_radius_meters) : null;
      const route = [
        {
          lat: Number(log.punch_in_lat),
          lng: Number(log.punch_in_lng),
          battery: null,
          recorded_at: log.punch_in_time,
          kind: 'punch_in',
        },
        ...pings.map((p) => ({
          lat: Number(p.lat),
          lng: Number(p.lng),
          battery: p.battery === null || p.battery === undefined ? null : Number(p.battery),
          recorded_at: p.recorded_at,
          kind: 'ping',
        })),
      ];
      return {
        attendance_id: log.id,
        user_id: log.user_id,
        full_name: user?.full_name || 'Unknown employee',
        employee_code: user?.employee_code || null,
        phone: user?.phone || null,
        site_id: log.site_id,
        site_name: site?.name || 'Unassigned site',
        site_latitude: site ? Number(site.latitude) : null,
        site_longitude: site ? Number(site.longitude) : null,
        allowed_radius_meters: allowed,
        punch_in_time: log.punch_in_time,
        punch_in_distance_meters: log.punch_in_distance_meters === null ? null : Number(log.punch_in_distance_meters),
        punch_in_selfie_url: log.punch_in_selfie_url,
        last_ping: lastPing
          ? {
              lat: Number(lastPing.lat),
              lng: Number(lastPing.lng),
              battery: lastPing.battery === null || lastPing.battery === undefined ? null : Number(lastPing.battery),
              accuracy: lastPing.accuracy === null || lastPing.accuracy === undefined ? null : Number(lastPing.accuracy),
              recorded_at: lastPing.recorded_at,
            }
          : null,
        latest_position: { lat: latestLat, lng: latestLng },
        distance_from_site_meters: distance,
        outside_geofence: distance !== null && allowed !== null ? !lunchBreak && distance > allowed : false,
        ping_count: pings.length,
        route,
      };
    });

    return res.status(200).json({ active, generated_at: now.toISOString() });
  } catch (err) {
    console.error('[admin/live-locations] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
