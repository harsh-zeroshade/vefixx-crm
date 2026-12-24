import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res, ['ADMIN', 'EMPLOYEE']);
    if (!user) return;
    const cid = user.role === 'ADMIN' ? await resolveCompanyId(user) : (user.company_id ?? null);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned.' });
    const today = new Date().toISOString().slice(0, 10);
    const limit = Math.min(Number(req.query?.limit) || 10, 50);
    const { data, error } = await supabase
      .from('holidays')
      .select('id, name, date, is_optional')
      .eq('company_id', cid)
      .gte('date', today)
      .order('date', { ascending: true })
      .limit(limit);
    if (error) throw error;
    return res.status(200).json({ holidays: data || [] });
  } catch (err) {
    console.error('[holidays/list] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}