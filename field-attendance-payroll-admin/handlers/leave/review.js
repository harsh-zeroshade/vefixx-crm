import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

// PUT /api/leave/review — ADMIN approves or rejects a leave request
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;
    if (req.method !== 'PUT') return methodNotAllowed(res);

    const { id, status, note } = req.body || {};
    const leaveId = Number(id);
    if (!Number.isInteger(leaveId) || leaveId <= 0 || !['approved', 'rejected'].includes(status)) {
      return sendError(res, 400, 'VALIDATION_ERROR', { message: 'id and status (approved|rejected) required.' });
    }

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    const { data: updated, error } = await supabase
      .from('leave_requests')
      .update({
        status,
        reviewed_by: admin.id,
        reviewed_at: new Date().toISOString(),
        review_note: note ?? null,
      })
      .eq('id', leaveId)
      .eq('company_id', cid)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    if (!updated) return sendError(res, 404, 'NOT_FOUND', { message: 'Leave request not found.' });

    if (status === 'approved') {
      const year = new Date(updated.from_date).getFullYear();
      const used = Number(updated.total_days) || 0;

      const { data: bal, error: balErr } = await supabase
        .from('leave_balances')
        .select('*')
        .eq('user_id', updated.user_id)
        .eq('leave_type_id', updated.leave_type_id)
        .eq('year', year)
        .maybeSingle();
      if (balErr) throw balErr;

      if (bal) {
        const { error: updErr } = await supabase
          .from('leave_balances')
          .update({ used: (Number(bal.used) || 0) + used })
          .eq('id', bal.id);
        if (updErr) throw updErr;
      } else {
        const { data: type } = await supabase
          .from('leave_types')
          .select('max_days_per_year')
          .eq('id', updated.leave_type_id)
          .maybeSingle();
        const { error: insErr } = await supabase.from('leave_balances').insert({
          company_id: cid,
          user_id: updated.user_id,
          leave_type_id: updated.leave_type_id,
          year,
          allocated: Number(type?.max_days_per_year) || 0,
          used,
        });
        if (insErr) throw insErr;
      }
    }

    return res.status(200).json({ leave_request: updated });
  } catch (err) {
    console.error('[leave/review] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
