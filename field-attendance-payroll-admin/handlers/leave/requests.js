import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

// GET /api/leave/requests?status=&user_id= — leave requests of the user's company
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const user = await requireAuth(req, res, ['ADMIN', 'EMPLOYEE']);
    if (!user) return;
    if (req.method !== 'GET') return methodNotAllowed(res);

    const cid = await resolveCompanyId(user);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    const status = typeof req.query?.status === 'string' ? req.query.status : '';
    const reqUserId = req.query?.user_id ? Number(req.query.user_id) : null;

    let q = supabase
      .from('leave_requests')
      .select('*')
      .eq('company_id', cid)
      .order('created_at', { ascending: false })
      .limit(200);
    if (user.role === 'EMPLOYEE') q = q.eq('user_id', user.id);
    else if (reqUserId && Number.isInteger(reqUserId)) q = q.eq('user_id', reqUserId);
    if (status && status !== 'all') q = q.eq('status', status);

    const { data: rows, error } = await q;
    if (error) throw error;
    const list = rows || [];

    const userIds = [...new Set(list.map((r) => r.user_id))];
    const typeIds = [...new Set(list.map((r) => r.leave_type_id))];
    const [usersRes, typesRes] = await Promise.all([
      userIds.length
        ? supabase.from('users').select('id, full_name, employee_code').in('id', userIds)
        : Promise.resolve({ data: [], error: null }),
      typeIds.length
        ? supabase.from('leave_types').select('id, name, code').in('id', typeIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (usersRes.error) throw usersRes.error;
    if (typesRes.error) throw typesRes.error;

    const userMap = new Map((usersRes.data || []).map((u) => [u.id, u]));
    const typeMap = new Map((typesRes.data || []).map((t) => [t.id, t]));
    const requests = list.map((r) => ({
      ...r,
      total_days: Number(r.total_days),
      employee_name: userMap.get(r.user_id)?.full_name || 'Unknown',
      employee_code: userMap.get(r.user_id)?.employee_code || '—',
      leave_type_name: typeMap.get(r.leave_type_id)?.name || '—',
      leave_type_code: typeMap.get(r.leave_type_id)?.code || '—',
    }));

    return res.status(200).json({ requests, count: requests.length });
  } catch (err) {
    console.error('[leave/requests] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
