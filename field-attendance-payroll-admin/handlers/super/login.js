// POST /api/super/login — platform owner sign-in (super_admins table).
import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { signToken, verifyPassword } from '../../lib/api/auth.js';
import { clientIp, enforceRateLimit } from '../../lib/api/rateLimit.js';

const schema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Email and password are required.', details: zodDetails(parsed.error) });
    }
    const lowerEmail = parsed.data.email.trim().toLowerCase();
    const ip = clientIp(req);
    if (!(await enforceRateLimit(req, res, `super-login:ip:${ip}`, { windowMs: 300_000, max: 20, durable: true, message: 'Too many sign-in attempts. Try again in a few minutes.' }))) return;
    if (!(await enforceRateLimit(req, res, `super-login:email:${lowerEmail}`, { windowMs: 300_000, max: 10, durable: true, message: 'Too many sign-in attempts. Try again in a few minutes.' }))) return;

    const { data: admin, error } = await supabase
      .from('super_admins')
      .select('id, email, password_hash, full_name, is_active')
      .eq('email', lowerEmail)
      .maybeSingle();
    if (error) throw error;

    const ok = admin ? await verifyPassword(parsed.data.password, admin.password_hash) : false;
    if (!admin || !ok || admin.is_active === false) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', { message: 'Incorrect email or password.' });
    }

    const token = signToken({ id: admin.id, role: 'SUPER_ADMIN', email: admin.email, full_name: admin.full_name });
    return res.status(200).json({
      token,
      admin: { id: admin.id, email: admin.email, full_name: admin.full_name },
    });
  } catch (err) {
    console.error('[super/login] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
