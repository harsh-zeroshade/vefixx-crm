import { z } from 'zod';
import supabase from '../../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../../lib/api/http.js';
import { VerificationError } from '../../../lib/api/emailVerification.js';
import { issuePasswordResetCode } from '../../../lib/api/passwordReset.js';
import { clientIp, enforceRateLimit } from '../../../lib/api/rateLimit.js';

const emailSchema = z.object({ email: z.string().trim().email('Enter a valid email address.') });

// POST /api/auth/password/forgot — send a 6-digit password reset code (app only, email only).
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const parsed = emailSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Enter a valid email address.', details: zodDetails(parsed.error) });
    }
    const email = parsed.data.email.toLowerCase();
    if (!(await enforceRateLimit(req, res, `forgot-password:${clientIp(req)}:${email}`, { windowMs: 600_000, max: 6, durable: true, message: 'Too many reset requests. Try again later.' }))) return;

    // Always answer the same way so the endpoint cannot be used to find accounts.
    const generic = { ok: true, sent: true, delivered: false, expires_in_seconds: 600, message: 'If an account exists for this email, we sent a 6-digit reset code.' };

    const { data: user, error } = await supabase
      .from('users')
      .select('id, email, full_name, is_active')
      .eq('email', email)
      .maybeSingle();
    if (error) throw error;
    if (!user || user.is_active === false) {
      return res.status(200).json(generic);
    }

    const result = await issuePasswordResetCode(email, user.full_name);
    if (!result.sent) {
      return sendError(res, 429, 'TOO_MANY_REQUESTS', {
        message: `Please wait ${result.retryAfter} seconds before requesting a new code.`,
        retry_after_seconds: result.retryAfter,
      });
    }
    return res.status(200).json({
      ok: true,
      sent: true,
      delivered: result.delivered,
      expires_in_seconds: 600,
      message: 'Enter the 6-digit code from your email and set a new password.',
    });
  } catch (err) {
    if (err instanceof VerificationError) return sendError(res, err.status, err.code, { message: err.message });
    console.error('[auth/password/forgot] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: 'Could not send the reset code right now. Try again in a moment.' });
  }
}
