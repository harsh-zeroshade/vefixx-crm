import { z } from 'zod';
import supabase from '../../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../../lib/api/http.js';
import { hashPassword, passwordPolicyError } from '../../../lib/api/auth.js';
import { VerificationError } from '../../../lib/api/emailVerification.js';
import { verifyPasswordResetCode } from '../../../lib/api/passwordReset.js';
import { clientIp, enforceRateLimit } from '../../../lib/api/rateLimit.js';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
  new_password: z.string().min(1, 'New password is required'),
});

// POST /api/auth/password/reset — verify the OTP and set a new password (app only).
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Enter the 6-digit code and your new password.', details: zodDetails(parsed.error) });
    }
    const email = parsed.data.email.toLowerCase();
    if (!(await enforceRateLimit(req, res, `reset-password:${clientIp(req)}:${email}`, { windowMs: 600_000, max: 12, durable: true, message: 'Too many reset attempts. Try again later.' }))) return;

    const policyError = passwordPolicyError(parsed.data.new_password, email);
    if (policyError) return sendError(res, 400, 'WEAK_PASSWORD', { message: policyError });

    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, is_active')
      .eq('email', email)
      .maybeSingle();
    if (error) throw error;
    if (!user || user.is_active === false) {
      return sendError(res, 400, 'INVALID_RESET_CODE', { message: 'The reset code is incorrect or has expired. Request a new code.' });
    }

    await verifyPasswordResetCode(email, parsed.data.code);

    const password_hash = await hashPassword(parsed.data.new_password);
    const { error: updateErr } = await supabase
      .from('users')
      .update({ password_hash, must_change_password: false })
      .eq('id', user.id);
    if (updateErr) throw updateErr;

    return res.status(200).json({
      ok: true,
      message: 'Password updated. Sign in with your new password.',
    });
  } catch (err) {
    if (err instanceof VerificationError) return sendError(res, err.status, err.code, { message: err.message });
    console.error('[auth/password/reset] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: 'Could not reset the password right now. Try again in a moment.' });
  }
}
