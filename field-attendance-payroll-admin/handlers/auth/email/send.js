import { z } from 'zod';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../../lib/api/http.js';
import {
  VerificationError,
  findAccount,
  issueVerificationCode,
} from '../../../lib/api/emailVerification.js';
import { clientIp, enforceRateLimit } from '../../../lib/api/rateLimit.js';

const schema = z.object({ email: z.string().email() });

// POST /api/auth/email/send — send or resend a 6-digit verification code
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', {
        message: 'Enter a valid email address.',
        details: zodDetails(parsed.error),
      });
    }
    const email = parsed.data.email.trim().toLowerCase();
    if (!(await enforceRateLimit(req, res, `email-send:${clientIp(req)}:${email}`, { windowMs: 600_000, max: 6, durable: true, message: 'Too many code requests. Try again later.' }))) return;
    const account = await findAccount(email);
    // Do not reveal whether an account exists for this email.
    if (!account || account.row.email_verified) {
      return res.status(200).json({
        ok: true,
        sent: true,
        delivered: false,
        expires_in_seconds: 600,
        message: 'If this email needs verification, we sent a 6-digit verification code.',
      });
    }

    const name = account.kind === 'user' ? account.row.full_name : account.row.name;
    const result = await issueVerificationCode(email, name);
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
      message: 'We sent a 6-digit verification code to your email.',
    });
  } catch (err) {
    if (err instanceof VerificationError) {
      return sendError(res, err.status, err.code, { message: err.message });
    }
    console.error('[auth/email/send] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
