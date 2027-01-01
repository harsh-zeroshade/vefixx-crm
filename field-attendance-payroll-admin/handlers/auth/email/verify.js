import { z } from 'zod';
import supabase from '../../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../../lib/api/http.js';
import { signToken, publicUser } from '../../../lib/api/auth.js';
import {
  VerificationError,
  findAccount,
  verifyEmailCode,
} from '../../../lib/api/emailVerification.js';
import { clientIp, enforceRateLimit } from '../../../lib/api/rateLimit.js';

const schema = z.object({
  email: z.string().email(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
});

// POST /api/auth/email/verify — confirm the code (users get a session token)
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', {
        message: 'Enter the 6-digit code from your email.',
        details: zodDetails(parsed.error),
      });
    }
    const email = parsed.data.email.trim().toLowerCase();
    if (!(await enforceRateLimit(req, res, `email-verify:${clientIp(req)}:${email}`, { windowMs: 600_000, max: 12, durable: true, message: 'Too many verification attempts. Try again later.' }))) return;
    const account = await findAccount(email);
    if (!account) {
      // Same answer for unknown and wrong codes so this endpoint cannot list accounts.
      return sendError(res, 400, 'INVALID_VERIFICATION_CODE', { message: 'The code is incorrect or has expired. Request a new code.' });
    }
    if (account.row.email_verified) {
      return sendError(res, 400, 'ALREADY_VERIFIED', { message: 'This email is already verified. Please sign in.' });
    }

    await verifyEmailCode(email, parsed.data.code);

    if (account.kind === 'company') {
      const { error } = await supabase
        .from('companies')
        .update({ email_verified: true })
        .eq('id', account.row.id);
      if (error) throw error;
      return res.status(200).json({ verified: true, type: 'company', email });
    }

    const { data: user, error } = await supabase
      .from('users')
      .update({ email_verified: true })
      .eq('id', account.row.id)
      .select('*')
      .single();
    if (error) throw error;
    if (user.is_active === false) {
      return sendError(res, 403, 'ACCOUNT_DISABLED', { message: 'This account has been deactivated' });
    }
    if (user.parent_verified === false) {
      return res.status(200).json({ verified: true, type: 'user', email, parent_verification_required: true });
    }
    return res.status(200).json({
      verified: true,
      type: 'user',
      token: signToken(user),
      user: publicUser(user),
    });
  } catch (err) {
    if (err instanceof VerificationError) {
      return sendError(res, err.status, err.code, { message: err.message });
    }
    console.error('[auth/email/verify] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
