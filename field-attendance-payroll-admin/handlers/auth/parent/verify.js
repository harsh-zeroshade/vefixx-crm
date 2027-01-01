import { z } from 'zod';
import supabase from '../../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../../lib/api/http.js';
import { signToken, publicUser } from '../../../lib/api/auth.js';
import { findAccount } from '../../../lib/api/emailVerification.js';
import { ParentVerificationError, verifyParentCode } from '../../../lib/api/parentVerification.js';
import { clientIp, enforceRateLimit } from '../../../lib/api/rateLimit.js';

const schema = z.object({
  email: z.string().email(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP'),
});

// POST /api/auth/parent/verify — confirm the parent/guardian OTP
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Enter the 6-digit OTP sent to the parent number.', details: zodDetails(parsed.error) });
    }
    const email = parsed.data.email.trim().toLowerCase();
    if (!(await enforceRateLimit(req, res, `parent-verify:${clientIp(req)}:${email}`, { windowMs: 600_000, max: 12, durable: true, message: 'Too many verification attempts. Try again later.' }))) return;
    const account = await findAccount(email);
    if (!account) {
      // Same answer for unknown and wrong codes so this endpoint cannot list accounts.
      return sendError(res, 400, 'INVALID_PARENT_CODE', { message: 'The parent OTP is incorrect or has expired. Request a new code.' });
    }

    if (account.row.parent_verified !== false) {
      return res.status(200).json({ verified: true, parent_verified: true, type: account.kind, email });
    }
    if (!account.row.parent_phone) {
      return sendError(res, 400, 'PARENT_PHONE_REQUIRED', { message: 'No parent phone number is saved for this account.' });
    }

    await verifyParentCode(account.row.parent_phone, parsed.data.code);

    if (account.kind === 'company') {
      const { error } = await supabase.from('companies').update({ parent_verified: true }).eq('id', account.row.id);
      if (error) throw error;
      // Keep the matching admin user row in sync.
      await supabase.from('users').update({ parent_verified: true }).eq('email', email);
      return res.status(200).json({ verified: true, parent_verified: true, type: 'company', email });
    }

    const { data: user, error } = await supabase
      .from('users')
      .update({ parent_verified: true })
      .eq('id', account.row.id)
      .select('*')
      .single();
    if (error) throw error;

    const payload = { verified: true, parent_verified: true, type: 'user', email };
    if (user.email_verified !== false && user.is_active !== false) {
      return res.status(200).json({ ...payload, token: signToken(user), user: publicUser(user) });
    }
    return res.status(200).json(payload);
  } catch (err) {
    if (err instanceof ParentVerificationError) {
      return sendError(res, err.status, err.code, { message: err.message });
    }
    console.error('[auth/parent/verify] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
