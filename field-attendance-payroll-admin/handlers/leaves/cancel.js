// POST /api/leaves/:id/cancel — employee cancels a pending leave request.
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE', 'ADMIN']);
    if (!user) return;
    if (req.method !== 'POST' && req.method !== 'PUT') return methodNotAllowed(res);

    const cid = await resolveCompanyId(user);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'Your account is not linked to a company site yet.' });

    const id = Number(req.leaveId ?? req.query?.id ?? req.body?.id);
    if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid leave id is required' });

    let q = supabase
      .from('leave_requests')
      .update({ status: 'cancelled' })
      .eq('id', id)
      .eq('company_id', cid)
      .eq('status', 'pending');
    if (user.role === 'EMPLOYEE') q = q.eq('user_id', user.id);
    const { data: updated, error } = await q.select('*').maybeSingle();
    if (error) throw error;
    if (!updated) return sendError(res, 404, 'NOT_FOUND', { message: 'Pending leave request not found.' });

    return res.status(200).json({ ok: true, leave_request: updated });
  } catch (err) {
    console.error('[leaves/cancel] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
