// Mobile employee leave API: GET /api/leaves (list) and POST /api/leaves (apply).
import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

const dateRe = /^\d{4}-\d{2}-\d{2}$/;

const applySchema = z.object({
  leave_type: z.string().max(40).optional(),
  leaveType: z.string().max(40).optional(),
  leave_type_id: z.coerce.number().int().positive().optional(),
  start_date: z.string().regex(dateRe, 'Use YYYY-MM-DD').optional(),
  startDate: z.string().regex(dateRe, 'Use YYYY-MM-DD').optional(),
  end_date: z.string().regex(dateRe, 'Use YYYY-MM-DD').optional(),
  endDate: z.string().regex(dateRe, 'Use YYYY-MM-DD').optional(),
  from_date: z.string().regex(dateRe, 'Use YYYY-MM-DD').optional(),
  to_date: z.string().regex(dateRe, 'Use YYYY-MM-DD').optional(),
  reason: z.string().max(1000).optional(),
});

function leaveKind(name, code) {
  const s = `${name || ''} ${code || ''}`.toLowerCase();
  if (s.includes('sick') || s === 'sl') return 'sick';
  if (s.includes('casual') || s === 'cl') return 'casual';
  if (s.includes('earned') || s.includes('privilege') || s === 'el') return 'earned';
  if (s.includes('unpaid') || s.includes('lwp')) return 'unpaid';
  return 'other';
}

function normalizeLeaveRequest(row, type) {
  const code = String(type?.code || '').toLowerCase();
  const kindFromCode = { cl: 'casual', sl: 'sick', el: 'earned', lwp: 'unpaid', ul: 'unpaid' }[code];
  return {
    id: row.id,
    user_id: row.user_id,
    leave_type_id: row.leave_type_id,
    leave_type: kindFromCode || leaveKind(type?.name, type?.code),
    leave_type_name: type?.name || 'Leave',
    leave_type_code: type?.code || null,
    from_date: String(row.from_date).slice(0, 10),
    to_date: String(row.to_date).slice(0, 10),
    start_date: String(row.from_date).slice(0, 10),
    end_date: String(row.to_date).slice(0, 10),
    total_days: Number(row.total_days),
    reason: row.reason || '',
    status: row.status,
    review_note: row.review_note || null,
    reviewer_note: row.review_note || null,
    reviewed_at: row.reviewed_at || null,
    created_at: row.created_at,
  };
}

async function resolveLeaveTypeId(cid, input) {
  const { data: types, error } = await supabase
    .from('leave_types')
    .select('*')
    .eq('company_id', cid)
    .order('id', { ascending: true });
  if (error) throw error;
  const list = types || [];
  if (input.leave_type_id) {
    const found = list.find((t) => t.id === input.leave_type_id);
    return found ? found.id : null;
  }
  const raw = String(input.leave_type ?? input.leaveType ?? 'casual').trim().toLowerCase();
  const codeMap = { casual: 'CL', sick: 'SL', earned: 'EL', privilege: 'EL', pl: 'EL', unpaid: 'LWP', lwp: 'LWP', other: 'OT' };
  const code = codeMap[raw] || raw.toUpperCase();
  let found = list.find((t) => String(t.code).toUpperCase() === code);
  if (found) return found.id;

  const nameMap = { casual: 'Casual Leave', sick: 'Sick Leave', earned: 'Earned Leave', unpaid: 'Unpaid Leave', other: 'Other Leave' };
  const name = nameMap[raw] || 'Other Leave';
  found = list.find((t) => String(t.name).toLowerCase() === name.toLowerCase());
  if (found) return found.id;

  // A new company may not have this leave type yet — create it.
  const { data: created, error: insErr } = await supabase
    .from('leave_types')
    .insert({
      company_id: cid,
      name,
      code,
      max_days_per_year: raw === 'unpaid' ? 0 : 12,
      is_paid: raw !== 'unpaid',
    })
    .select('*')
    .single();
  if (insErr) throw insErr;
  return created.id;
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE', 'ADMIN']);
    if (!user) return;

    const cid = await resolveCompanyId(user);
    if (!cid) {
      return sendError(res, 400, 'NO_COMPANY', {
        message: 'Your account is not linked to a company site yet. Ask your administrator to assign your site.',
      });
    }

    if (req.method === 'GET') {
      let q = supabase
        .from('leave_requests')
        .select('*')
        .eq('company_id', cid)
        .order('created_at', { ascending: false })
        .limit(200);
      if (user.role === 'EMPLOYEE') q = q.eq('user_id', user.id);
      const [rowsRes, typesRes] = await Promise.all([
        q,
        supabase.from('leave_types').select('id, name, code').eq('company_id', cid),
      ]);
      if (rowsRes.error) throw rowsRes.error;
      if (typesRes.error) throw typesRes.error;
      const rows = rowsRes.data;
      const types = typesRes.data;
      const typeMap = new Map((types || []).map((t) => [t.id, t]));
      const leaves = (rows || []).map((r) => normalizeLeaveRequest(r, typeMap.get(r.leave_type_id)));

      return res.status(200).json({ leaves, records: leaves });
    }

    if (req.method === 'POST') {
      const parsed = applySchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const fromDate = input.start_date ?? input.startDate ?? input.from_date;
      const toDate = input.end_date ?? input.endDate ?? input.to_date;
      const reason = (input.reason || '').trim();
      if (!fromDate || !toDate) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Start date and end date are required.' });
      if (toDate < fromDate) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'End date must be on or after the start date.' });
      if (reason.length < 3) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Add a short reason for the leave.' });

      const typeId = await resolveLeaveTypeId(cid, input);
      if (!typeId) return sendError(res, 400, 'INVALID_LEAVE_TYPE', { message: 'That leave type does not exist for your company.' });

      const totalDays = Math.max(1, Math.round((new Date(`${toDate}T00:00:00Z`).getTime() - new Date(`${fromDate}T00:00:00Z`).getTime()) / 86400000) + 1);

      const { data: created, error } = await supabase
        .from('leave_requests')
        .insert({
          company_id: cid,
          user_id: user.id,
          leave_type_id: typeId,
          from_date: fromDate,
          to_date: toDate,
          total_days: totalDays,
          reason,
          status: 'pending',
        })
        .select('*')
        .single();
      if (error) throw error;

      const { data: type } = await supabase.from('leave_types').select('id, name, code').eq('id', typeId).maybeSingle();
      return res.status(201).json({ leave: normalizeLeaveRequest(created, type), leave_request: created });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[leaves] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
