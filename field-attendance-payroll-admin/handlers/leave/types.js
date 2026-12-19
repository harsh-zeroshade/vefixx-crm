import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

// GET /api/leave/types — leave types of the user's company
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const user = await requireAuth(req, res, ['ADMIN', 'EMPLOYEE']);
    if (!user) return;
    if (req.method !== 'GET') return methodNotAllowed(res);

    const cid = await resolveCompanyId(user);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    const { data, error } = await supabase
      .from('leave_types')
      .select('*')
      .eq('company_id', cid)
      .order('name', { ascending: true });
    if (error) throw error;

    return res.status(200).json({ leave_types: data || [] });
  } catch (err) {
    console.error('[leave/types] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
