import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { verifyPassword, signToken, publicUser } from '../../lib/api/auth.js';
import { VerificationError, issueVerificationCode } from '../../lib/api/emailVerification.js';
import { ParentVerificationError, issueParentCode, maskPhone } from '../../lib/api/parentVerification.js';
import { clientIp, checkRateLimit, rateLimitResponse } from '../../lib/api/rateLimit.js';

const schema = z.object({
  email: z.string().min(3, 'Email is required'),
  password: z.string().min(1, 'Password is required'),
});

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
    const email = parsed.data.email.trim().toLowerCase();
    const ip = clientIp(req);
    const ipLimit = checkRateLimit(`login:ip:${ip}`, { windowMs: 300_000, max: 50 });
    if (!ipLimit.allowed) return rateLimitResponse(res, ipLimit.retryAfter, 'Too many sign-in attempts. Try again in a few minutes.');
    const emailLimit = checkRateLimit(`login:email:${ip}:${email}`, { windowMs: 300_000, max: 15 });
    if (!emailLimit.allowed) return rateLimitResponse(res, emailLimit.retryAfter, 'Too many sign-in attempts for this email. Try again in a few minutes.');
    let { data: user, error } = await supabase.from('users').select('*').eq('email', email).maybeSingle();
    if (error) throw error;
    let ok = user ? await verifyPassword(parsed.data.password, user.password_hash) : false;

    // Company accounts made before the admin user existed: create the ADMIN user on first login.
    if (!user) {
      const { data: company, error: companyErr } = await supabase.from('companies').select('*').eq('email', email).maybeSingle();
      if (companyErr) throw companyErr;
      if (company && (await verifyPassword(parsed.data.password, company.password_hash))) {
        const { data: created, error: createErr } = await supabase
          .from('users')
          .insert({
            email,
            password_hash: company.password_hash,
            full_name: company.name,
            role: 'ADMIN',
            company_id: company.id,
            email_verified: company.email_verified === true,
          })
          .select('*')
          .single();
        if (createErr) throw createErr;
        user = created;
        ok = true;
      }
    }

    if (!user || !ok) return sendError(res, 401, 'INVALID_CREDENTIALS', { message: 'Incorrect email or password' });
    if (user.is_active === false) return sendError(res, 403, 'ACCOUNT_DISABLED', { message: 'This account has been deactivated' });
    if (user.email_verified === false) {
      try {
        await issueVerificationCode(email, user.full_name);
      } catch (error) {
        if (!(error instanceof VerificationError)) throw error;
      }
      return sendError(res, 403, 'EMAIL_NOT_VERIFIED', {
        message: `Verify your email to continue. Enter the 6-digit code we sent to ${email}.`,
        email,
      });
    }
    if (user.parent_verified === false) {
      const masked = maskPhone(user.parent_phone || '');
      try {
        if (user.parent_phone) await issueParentCode(user.parent_phone, user.full_name);
      } catch (error) {
        if (!(error instanceof ParentVerificationError)) throw error;
      }
      return sendError(res, 403, 'PARENT_VERIFICATION_REQUIRED', {
        message: `Enter the 6-digit OTP sent to your parent/guardian number ${masked}.`,
        email,
        parent_phone: masked,
      });
    }
    return res.status(200).json({ token: signToken(user), user: publicUser(user) });
  } catch (err) {
    console.error('[auth/login] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
