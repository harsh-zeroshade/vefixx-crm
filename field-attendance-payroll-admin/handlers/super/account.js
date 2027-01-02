// GET /api/super/account — current super admin profile.
// PUT /api/super/account — action: 'password' | 'profile' | 'create_admin'.
import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { hashPassword, passwordPolicyError, verifyPassword } from '../../lib/api/auth.js';
import { requireSuperAdmin } from '../../lib/api/superAuth.js';
import { clientIp, enforceRateLimit } from '../../lib/api/rateLimit.js';

const schema = z.object({
  action: z.enum(['password', 'profile', 'create_admin']),
  current_password: z.string().max(128).optional(),
  new_password: z.string().max(128).optional(),
  full_name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().max(160).optional(),
});

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const payload = requireSuperAdmin(req, res);
    if (!payload) return;

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('super_admins')
        .select('id, email, full_name, is_active, created_at')
        .eq('id', payload.sub)
        .maybeSingle();
      if (error) throw error;
      if (!data) return sendError(res, 404, 'NOT_FOUND', { message: 'Account not found.' });
      return res.status(200).json({ admin: data });
    }

    if (req.method === 'PUT') {
      const parsed = schema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;

      if (input.action === 'profile') {
        if (!input.full_name) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Enter your name.' });
        const { error } = await supabase.from('super_admins').update({ full_name: input.full_name }).eq('id', payload.sub);
        if (error) throw error;
        return res.status(200).json({ ok: true, full_name: input.full_name });
      }

      if (input.action === 'password') {
        if (!(await enforceRateLimit(req, res, `super-password:${clientIp(req)}:${payload.sub}`, { windowMs: 600_000, max: 10, durable: true, message: 'Too many password attempts. Try again later.' }))) return;
        const { current_password, new_password } = input;
        if (!current_password || !new_password) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Enter the current and new password.' });
        const policyError = passwordPolicyError(new_password, payload.email);
        if (policyError) return sendError(res, 400, 'WEAK_PASSWORD', { message: policyError });
        const { data: row, error: rowErr } = await supabase
          .from('super_admins')
          .select('id, password_hash')
          .eq('id', payload.sub)
          .maybeSingle();
        if (rowErr) throw rowErr;
        if (!row) return sendError(res, 404, 'NOT_FOUND', { message: 'Account not found.' });
        if (!(await verifyPassword(current_password, row.password_hash))) {
          return sendError(res, 400, 'INVALID_CURRENT_PASSWORD', { message: 'Current password is incorrect.' });
        }
        const password_hash = await hashPassword(new_password);
        const { error } = await supabase.from('super_admins').update({ password_hash }).eq('id', payload.sub);
        if (error) throw error;
        return res.status(200).json({ ok: true, message: 'Password updated.' });
      }

      // action === 'create_admin'
      if (!(await enforceRateLimit(req, res, `super-create:${clientIp(req)}`, { windowMs: 600_000, max: 10, durable: true, message: 'Too many attempts. Try again later.' }))) return;
      const { email, full_name, new_password } = input;
      if (!email || !full_name || !new_password) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Email, name and password are required.' });
      const lowerEmail = email.toLowerCase();
      const policyError = passwordPolicyError(new_password, lowerEmail);
      if (policyError) return sendError(res, 400, 'WEAK_PASSWORD', { message: policyError });
      const { data: existing, error: existingErr } = await supabase.from('super_admins').select('id').eq('email', lowerEmail).maybeSingle();
      if (existingErr) throw existingErr;
      if (existing) return sendError(res, 409, 'EMAIL_EXISTS', { message: 'A super admin with this email already exists.' });
      const password_hash = await hashPassword(new_password);
      const { data: created, error: insErr } = await supabase
        .from('super_admins')
        .insert({ email: lowerEmail, full_name, password_hash, is_active: true })
        .select('id, email, full_name, is_active, created_at')
        .single();
      if (insErr) throw insErr;
      return res.status(201).json({ ok: true, admin: created });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[super/account] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
