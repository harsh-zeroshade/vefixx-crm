// GET /api/leaves/balance — remaining leave days for the signed-in employee.
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE', 'ADMIN']);
    if (!user) return;
    if (req.method !== 'GET') return methodNotAllowed(res);

    const cid = await resolveCompanyId(user);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'Your account is not linked to a company site yet.' });

    const year = new Date().getFullYear();
    const [typesRes, balancesRes] = await Promise.all([
      supabase.from('leave_types').select('id, name, code, max_days_per_year').eq('company_id', cid),
      supabase.from('leave_balances').select('*').eq('user_id', user.id).eq('year', year),
    ]);
    if (typesRes.error) throw typesRes.error;
    if (balancesRes.error) throw balancesRes.error;

    const balanceMap = new Map((balancesRes.data || []).map((b) => [b.leave_type_id, b]));
    const result = { sick: 0, casual: 0, earned: 0 };
    for (const t of typesRes.data || []) {
      const s = `${t.name || ''} ${t.code || ''}`.toLowerCase();
      const key = s.includes('sick') || t.code === 'SL' ? 'sick' : s.includes('casual') || t.code === 'CL' ? 'casual' : s.includes('earned') || t.code === 'EL' ? 'earned' : null;
      if (!key) continue;
      const bal = balanceMap.get(t.id);
      const allocated = bal ? Number(bal.allocated) : Number(t.max_days_per_year) || 0;
      const used = bal ? Number(bal.used) : 0;
      result[key] = Math.max(0, Math.round((allocated - used) * 10) / 10);
    }

    return res.status(200).json({ ...result, year, sick_leave: result.sick, casual_leave: result.casual, earned_leave: result.earned });
  } catch (err) {
    console.error('[leaves/balance] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
