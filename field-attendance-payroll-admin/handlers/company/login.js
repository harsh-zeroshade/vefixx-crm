import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { verifyPassword, signToken } from '../../lib/api/auth.js';
import { VerificationError, issueVerificationCode } from '../../lib/api/emailVerification.js';
import { clientIp, enforceRateLimit } from '../../lib/api/rateLimit.js';

const schema = z.object({
  email: z.string().trim().min(3, 'Email is required'),
  password: z.string().min(1, 'Password is required'),
});

// POST /api/company/login — company admin login
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Email and password are required.', details: zodDetails(parsed.error) });
    }
    const { email, password } = parsed.data;
    const lowerEmail = String(email).trim().toLowerCase();
    const ip = clientIp(req);
    if (!(await enforceRateLimit(req, res, `company-login:ip:${ip}`, { windowMs: 300_000, max: 40, durable: true, message: 'Too many sign-in attempts. Try again in a few minutes.' }))) return;
    if (!(await enforceRateLimit(req, res, `company-login:email:${lowerEmail}`, { windowMs: 300_000, max: 15, durable: true, message: 'Too many sign-in attempts for this email. Try again in a few minutes.' }))) return;
    const { data: company, error } = await supabase
      .from('companies')
      .select('*')
      .eq('email', lowerEmail)
      .maybeSingle();
    if (error) throw error;

    const ok = company ? await verifyPassword(String(password), company.password_hash) : false;
    if (!company || !ok) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', { message: 'Incorrect email or password.' });
    }
    if (company.is_active === false) {
      return sendError(res, 403, 'ACCOUNT_DISABLED', { message: 'This company account has been deactivated.' });
    }
    if (company.email_verified === false) {
      try {
        await issueVerificationCode(lowerEmail, company.name);
      } catch (err) {
        if (!(err instanceof VerificationError)) throw err;
      }
      return sendError(res, 403, 'EMAIL_NOT_VERIFIED', {
        message: `Verify your email to continue. Enter the 6-digit code we sent to ${lowerEmail}.`,
        email: lowerEmail,
      });
    }

    const expiry = company.plan_expires_at ? new Date(company.plan_expires_at) : null;
    const isExpired = expiry ? expiry.getTime() < Date.now() - 3 * 86400000 : false;
    if (isExpired) {
      return sendError(res, 403, 'SUBSCRIPTION_EXPIRED', {
        message: 'Your subscription has expired. Please renew to continue.',
        expired_at: expiry?.toISOString(),
      });
    }

    const { data: plan } = company.plan_id
      ? await supabase.from('subscription_plans').select('*').eq('id', company.plan_id).maybeSingle()
      : { data: null };

    const token = signToken({
      id: company.id,
      role: 'COMPANY_ADMIN',
      email: company.email,
      full_name: company.name,
    });

    return res.status(200).json({
      token,
      company: {
        id: company.id,
        name: company.name,
        email: company.email,
        plan: plan ?? null,
        trial_ends_at: company.trial_ends_at,
        plan_expires_at: company.plan_expires_at,
      },
    });
  } catch (err) {
    console.error('[company/login] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
