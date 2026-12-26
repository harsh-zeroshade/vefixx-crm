import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth, hashPassword, publicUser } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

const schema = z.object({
  email: z.string().regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  full_name: z.string().min(2, 'Full name is required').max(80),
  phone: z.string().max(30).optional().nullable(),
  employee_code: z.string().max(24).optional().nullable(),
  bank_account: z.string().trim().max(30).optional().nullable(),
  bank_ifsc: z.string().trim().max(15).optional().nullable().transform((v) => (v ? v.toUpperCase() : v)),
  pan_number: z.string().trim().max(15).optional().nullable().transform((v) => (v ? v.toUpperCase() : v)),
  site_id: z.coerce.number().int().positive().optional().nullable(),
  monthly_base_salary: z.coerce.number().min(0, 'Salary cannot be negative').max(10000000),
  standard_shift_hours: z.coerce.number().min(1).max(16).optional(),
  role: z.enum(['EMPLOYEE', 'ADMIN']).optional(),
});

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
    const input = parsed.data;
    const email = input.email.trim().toLowerCase();

    const { data: existing, error: existingErr } = await supabase.from('users').select('id').eq('email', email).maybeSingle();
    if (existingErr) throw existingErr;
    if (existing) return sendError(res, 409, 'EMAIL_EXISTS', { message: 'A user with this email already exists' });

    if (input.site_id) {
      const { data: site, error: siteErr } = await supabase.from('geofence_sites').select('id').eq('id', input.site_id).eq('company_id', cid).maybeSingle();
      if (siteErr) throw siteErr;
      if (!site) return sendError(res, 400, 'SITE_NOT_FOUND', { message: 'The selected geofence site does not exist' });
    }

    const password_hash = await hashPassword(input.password);
    const { data: created, error: insertErr } = await supabase
      .from('users')
      .insert({
        email,
        password_hash,
        full_name: input.full_name.trim(),
        role: input.role || 'EMPLOYEE',
        company_id: cid,
        phone: input.phone || null,
        employee_code: input.employee_code || null,
        bank_account: input.bank_account || null,
        bank_ifsc: input.bank_ifsc || null,
        pan_number: input.pan_number || null,
        site_id: input.site_id || null,
        monthly_base_salary: input.monthly_base_salary,
        standard_shift_hours: input.standard_shift_hours ?? 8,
        is_active: true,
        email_verified: false,
      })
      .select('*')
      .single();
    if (insertErr) throw insertErr;

    return res.status(201).json({ user: publicUser(created) });
  } catch (err) {
    console.error('[auth/register-employee] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
