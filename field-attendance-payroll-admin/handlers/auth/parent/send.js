import { z } from 'zod';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../../lib/api/http.js';
import { findAccount } from '../../../lib/api/emailVerification.js';
import {
  ParentVerificationError,
  issueParentCode,
  maskPhone,
} from '../../../lib/api/parentVerification.js';
import { clientIp, checkRateLimit, rateLimitResponse } from '../../../lib/api/rateLimit.js';

const schema = z.object({ email: z.string().email() });

// POST /api/auth/parent/send — send or resend the parent/guardian OTP (under-18 accounts)
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Enter a valid email address.', details: zodDetails(parsed.error) });
    }
    const email = parsed.data.email.trim().toLowerCase();
    const limit = checkRateLimit(`parent-send:${clientIp(req)}:${email}`, { windowMs: 600_000, max: 6 });
    if (!limit.allowed) return rateLimitResponse(res, limit.retryAfter, 'Too many code requests. Try again later.');
    const account = await findAccount(email);
    if (!account) return sendError(res, 404, 'ACCOUNT_NOT_FOUND', { message: 'No account exists for this email.' });
    if (account.row.parent_verified !== false) {
      return sendError(res, 400, 'ALREADY_VERIFIED', { message: 'Parent verification is already complete.' });
    }
    if (!account.row.parent_phone) {
      return sendError(res, 400, 'PARENT_PHONE_REQUIRED', { message: 'No parent phone number is saved for this account.' });
    }

    const name = account.kind === 'user' ? account.row.full_name : account.row.name;
    const result = await issueParentCode(account.row.parent_phone, name);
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
      parent_phone: maskPhone(account.row.parent_phone),
      expires_in_seconds: 600,
      message: `We sent a 6-digit parent consent code to ${maskPhone(account.row.parent_phone)}.`,
    });
  } catch (err) {
    if (err instanceof ParentVerificationError) {
      return sendError(res, err.status, err.code, { message: err.message });
    }
    console.error('[auth/parent/send] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
