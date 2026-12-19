import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';

// GET /api/attendance/history — completed + active records for the signed-in employee.
// The shape matches the mobile app's normalizeHistory(): { success, records }.
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE', 'ADMIN']);
    if (!user) return;

    const { data, error } = await supabase
      .from('attendance_logs')
      .select('*')
      .eq('user_id', user.id)
      .order('punch_in_time', { ascending: false })
      .limit(120);
    if (error) throw error;

    const siteIds = [...new Set((data || []).map((r) => r.site_id).filter((id) => id != null))];
    const siteNames = new Map();
    if (siteIds.length) {
      const { data: sites, error: siteErr } = await supabase
        .from('geofence_sites')
        .select('id, name')
        .in('id', siteIds);
      if (siteErr) throw siteErr;
      (sites || []).forEach((s) => siteNames.set(s.id, s.name));
    }

    const records = (data || []).map((row) => ({
      id: String(row.id),
      date: String(row.work_date).slice(0, 10),
      punch_in_at: row.punch_in_time,
      punch_out_at: row.punch_out_time ?? null,
      total_hours: Number(row.net_working_hours) || 0,
      earned_salary: Number(row.daily_earned_salary) || 0,
      site_name: row.site_id != null ? siteNames.get(row.site_id) ?? null : null,
      status: row.status === 'PUNCHED_IN' ? 'active' : 'completed',
    }));

    return res.status(200).json({ success: true, records });
  } catch (err) {
    console.error('[attendance/history] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
