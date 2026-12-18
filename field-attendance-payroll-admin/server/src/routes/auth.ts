import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler, authenticate, requireRole, signToken, type AuthedRequest, type AuthUser } from '../middleware/auth.js';
import { VerificationError, issueVerificationCode } from '../utils/emailVerification.js';

export const authRouter = Router();

const loginSchema = z.object({ email: z.string().min(3), password: z.string().min(1) });

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  full_name: z.string().min(2).max(80),
  phone: z.string().max(30).optional().nullable(),
  employee_code: z.string().max(24).optional().nullable(),
  site_id: z.coerce.number().int().positive().optional().nullable(),
  monthly_base_salary: z.coerce.number().min(0),
  standard_shift_hours: z.coerce.number().min(1).max(16).optional(),
  role: z.enum(['EMPLOYEE', 'ADMIN']).optional(),
});

export function publicUser(u: AuthUser & { created_at?: string }) {
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: u.role,
    phone: u.phone,
    employee_code: u.employee_code,
    site_id: u.site_id,
    monthly_base_salary: Number(u.monthly_base_salary),
    standard_shift_hours: Number(u.standard_shift_hours),
    is_active: u.is_active,
    created_at: u.created_at,
    company_id: (u as any).company_id ?? null,
  };
}

// POST /api/auth/login
 authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const result = await query<AuthUser & { password_hash: string }>('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    const ok = user ? await bcrypt.compare(parsed.data.password, user.password_hash) : false;
    if (!user || !ok) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Incorrect email or password' });
      return;
    }
    if (!user.is_active) {
      res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'This account has been deactivated' });
      return;
    }
    if (!(user as any).email_verified) {
      try {
        await issueVerificationCode(email, user.full_name);
      } catch (error) {
        if (!(error instanceof VerificationError)) throw error;
      }
      res.status(403).json({
        error: 'EMAIL_NOT_VERIFIED',
        message: `Verify your email to continue. Enter the 6-digit code we sent to ${email}.`,
        email,
      });
      return;
    }
    res.json({ token: signToken({ id: user.id, role: user.role, email: user.email, full_name: user.full_name, company_id: (user as any).company_id ?? null }), user: publicUser(user) });
  })
);

// POST /api/auth/register-employee (ADMIN only)
authRouter.post(
  '/register-employee',
  authenticate,
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
      return;
    }
    const input = parsed.data;
    const email = input.email.trim().toLowerCase();
    const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length) {
      res.status(409).json({ error: 'EMAIL_EXISTS', message: 'A user with this email already exists' });
      return;
    }
    const passwordHash = await bcrypt.hash(input.password, 10);
    const inserted = await query<AuthUser & { created_at: string }>(
      `INSERT INTO users (email, password_hash, full_name, role, phone, employee_code, site_id, monthly_base_salary, standard_shift_hours, email_verified)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,FALSE) RETURNING *`,
      [email, passwordHash, input.full_name.trim(), input.role ?? 'EMPLOYEE', input.phone ?? null, input.employee_code ?? null, input.site_id ?? null, input.monthly_base_salary, input.standard_shift_hours ?? 8]
    );
    res.status(201).json({ user: publicUser(inserted.rows[0]) });
  })
);

// GET /api/auth/me
authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthedRequest, res) => {
    res.json({ user: publicUser(req.user!) });
  })
);
