import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { enrichAlerts } from '../../lib/api/enrich.js';
import { todayDateString } from '../../lib/api/salary.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;
    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });
    const limit = Math.min(Math.max(Number(req.query?.limit) || 50, 1), 200);
    const scope = String(req.query?.scope || 'all');

    let query = supabase.from('geofence_alerts').select('*').eq('company_id', cid).order('created_at', { ascending: false }).limit(limit);
    if (scope === 'today') query = query.gte('created_at', `${todayDateString()}T00:00:00.000Z`);
    const { data, error } = await query;
    if (error) throw error;
    const alerts = await enrichAlerts(data || []);
    return res.status(200).json({ alerts, count: alerts.length });
  } catch (err) {
    console.error('[admin/geofence-alerts] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
