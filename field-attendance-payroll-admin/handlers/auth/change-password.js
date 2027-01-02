import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth, hashPassword, verifyPassword, passwordPolicyError, publicUser, invalidateUserCache } from '../../lib/api/auth.js';
import { clientIp, enforceRateLimit } from '../../lib/api/rateLimit.js';

const schema = z.object({
  current_password: z.string().min(1, 'Current password is required'),
  new_password: z.string().min(1, 'New password is required'),
});

// POST /api/auth/change-password — used by the app after first login and from admin profile.
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE', 'ADMIN']);
    if (!user) return;

    if (!(await enforceRateLimit(req, res, `change-password:${clientIp(req)}:${user.id}`, { windowMs: 600_000, max: 10, durable: true, message: 'Too many password attempts. Try again later.' }))) return;

    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Enter your current and new password.', details: zodDetails(parsed.error) });
    }
    const { current_password, new_password } = parsed.data;

    const policyError = passwordPolicyError(new_password, user.email);
    if (policyError) return sendError(res, 400, 'WEAK_PASSWORD', { message: policyError });
    if (new_password === current_password) {
      return sendError(res, 400, 'PASSWORD_UNCHANGED', { message: 'New password must be different from the current password.' });
    }

    const { data: row, error: rowErr } = await supabase
      .from('users')
      .select('id, email, password_hash')
      .eq('id', user.id)
      .maybeSingle();
    if (rowErr) throw rowErr;
    if (!row) return sendError(res, 404, 'NOT_FOUND', { message: 'Account not found.' });

    const ok = await verifyPassword(current_password, row.password_hash);
    if (!ok) {
      return sendError(res, 400, 'INVALID_CURRENT_PASSWORD', { message: 'Current password is incorrect.' });
    }

    const password_hash = await hashPassword(new_password);
    const { data: updated, error: updateErr } = await supabase
      .from('users')
      .update({ password_hash, must_change_password: false })
      .eq('id', user.id)
      .select('*')
      .single();
    if (updateErr) throw updateErr;
    invalidateUserCache(user.id);

    return res.status(200).json({
      ok: true,
      message: 'Password updated successfully.',
      user: publicUser({ ...user, ...updated }),
    });
  } catch (err) {
    console.error('[auth/change-password] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
