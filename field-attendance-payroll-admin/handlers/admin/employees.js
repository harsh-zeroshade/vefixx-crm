import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth, publicUser } from '../../lib/api/auth.js';

const updateSchema = z.object({
  full_name: z.string().min(2).max(80).optional(),
  phone: z.string().max(30).optional().nullable(),
  employee_code: z.string().max(24).optional().nullable(),
  site_id: z.coerce.number().int().positive().nullable().optional(),
  monthly_base_salary: z.coerce.number().min(0).max(10000000).optional(),
  standard_shift_hours: z.coerce.number().min(1).max(16).optional(),
  is_active: z.boolean().optional(),
});

async function listEmployees() {
  const [usersRes, sitesRes, activeRes] = await Promise.all([
    supabase.from('users').select('*').eq('role', 'EMPLOYEE').order('full_name', { ascending: true }),
    supabase.from('geofence_sites').select('*'),
    supabase.from('attendance_logs').select('id, user_id, punch_in_time, site_id, status').eq('status', 'PUNCHED_IN'),
  ]);
  if (usersRes.error) throw usersRes.error;
  if (sitesRes.error) throw sitesRes.error;
  if (activeRes.error) throw activeRes.error;
  const siteMap = new Map((sitesRes.data || []).map((s) => [s.id, s]));
  const activeMap = new Map((activeRes.data || []).map((l) => [l.user_id, l]));
  return (usersRes.data || []).map((u) => {
    const site = u.site_id ? siteMap.get(u.site_id) : null;
    const active = activeMap.get(u.id);
    return {
      ...publicUser(u),
      site_name: site?.name || null,
      active_shift_id: active?.id || null,
      active_punch_in_time: active?.punch_in_time || null,
    };
  });
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    if (req.method === 'GET') {
      const employees = await listEmployees();
      return res.status(200).json({ employees });
    }

    if (req.method === 'PUT') {
      const body = req.body || {};
      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid employee id is required' });
      const parsed = updateSchema.safeParse(body);
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const updates = {};
      for (const key of ['full_name', 'phone', 'employee_code', 'site_id', 'monthly_base_salary', 'standard_shift_hours', 'is_active']) {
        if (input[key] !== undefined) updates[key] = input[key];
      }
      if (Object.keys(updates).length === 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'No fields to update' });
      const { data: updated, error } = await supabase.from('users').update(updates).eq('id', id).eq('role', 'EMPLOYEE').select('*').maybeSingle();
      if (error) throw error;
      if (!updated) return sendError(res, 404, 'EMPLOYEE_NOT_FOUND', { message: 'Employee not found' });
      const employees = await listEmployees();
      return res.status(200).json({ employee: employees.find((e) => e.id === id), employees });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query?.id ?? req.body?.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid employee id is required' });
      if (id === admin.id) return sendError(res, 400, 'CANNOT_DELETE_SELF', { message: 'You cannot delete your own admin account' });
      const { error } = await supabase.from('users').delete().eq('id', id).eq('role', 'EMPLOYEE');
      if (error) throw error;
      return res.status(200).json({ ok: true, id });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[admin/employees] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
