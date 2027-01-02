import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth, publicUser, invalidateUserCache } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

const bankAccountSchema = z.string().trim().max(30).optional().nullable();
const bankIfscSchema = z.string().trim().max(15).optional().nullable().transform((v) => (v ? v.toUpperCase() : v));
const bankNameSchema = z.string().trim().max(100).optional().nullable();

const updateSchema = z.object({
  full_name: z.string().min(2).max(80).optional(),
  phone: z.string().max(30).optional().nullable(),
  employee_code: z.string().max(24).optional().nullable(),
  bank_account: bankAccountSchema,
  bank_ifsc: bankIfscSchema,
  bank_account_name: bankNameSchema,
  site_id: z.coerce.number().int().positive().nullable().optional(),
  monthly_base_salary: z.coerce.number().min(0).max(10000000).optional(),
  standard_shift_hours: z.coerce.number().min(1).max(16).optional(),
  is_active: z.boolean().optional(),
  reset_face: z.boolean().optional(),
});

async function listEmployees(cid) {
  const [usersRes, sitesRes, activeRes] = await Promise.all([
    supabase.from('users').select('*').eq('role', 'EMPLOYEE').eq('company_id', cid).order('full_name', { ascending: true }),
    supabase.from('geofence_sites').select('*').eq('company_id', cid),
    supabase.from('attendance_logs').select('id, user_id, punch_in_time, site_id, status, company_id').eq('status', 'PUNCHED_IN').eq('company_id', cid),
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

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    if (req.method === 'GET') {
      const employees = await listEmployees(cid);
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
      for (const key of ['full_name', 'phone', 'employee_code', 'bank_account', 'bank_ifsc', 'bank_account_name', 'site_id', 'monthly_base_salary', 'standard_shift_hours', 'is_active']) {
        if (input[key] !== undefined) updates[key] = input[key];
      }
      if (input.reset_face === true) {
        updates.face_descriptor = null;
        updates.face_photo_url = null;
        updates.face_enrolled_at = null;
      }
      if (Object.keys(updates).length === 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'No fields to update' });
      if (updates.site_id) {
        const { data: site, error: siteErr } = await supabase
          .from('geofence_sites')
          .select('id')
          .eq('id', updates.site_id)
          .eq('company_id', cid)
          .maybeSingle();
        if (siteErr) throw siteErr;
        if (!site) return sendError(res, 400, 'SITE_NOT_FOUND', { message: 'The selected site does not belong to your company' });
      }
      const { data: updated, error } = await supabase
        .from('users')
        .update(updates)
        .eq('id', id)
        .eq('role', 'EMPLOYEE')
        .eq('company_id', cid)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (!updated) return sendError(res, 404, 'EMPLOYEE_NOT_FOUND', { message: 'Employee not found' });
      invalidateUserCache(id);
      const employees = await listEmployees(cid);
      return res.status(200).json({ employee: employees.find((e) => e.id === id), employees });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query?.id ?? req.body?.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid employee id is required' });
      if (id === admin.id) return sendError(res, 400, 'CANNOT_DELETE_SELF', { message: 'You cannot delete your own admin account' });
      const { error } = await supabase.from('users').delete().eq('id', id).eq('role', 'EMPLOYEE').eq('company_id', cid);
      if (error) throw error;
      invalidateUserCache(id);
      return res.status(200).json({ ok: true, id });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[admin/employees] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
