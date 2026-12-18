/**
 * Company (tenant) authentication + registration routes.
 * POST /api/company/register  — new company signup (creates account + 14-day trial)
 * POST /api/company/login     — company admin login
 * GET  /api/company/me        — current company + plan info
 * GET  /api/company/plan      — subscription plan details
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from '../db.js';
import {
  asyncHandler,
  authenticate,
  requireRole,
  signToken,
  type AuthedRequest,
} from '../middleware/auth.js';
import { VerificationError, issueVerificationCode } from '../utils/emailVerification.js';

export const companyRouter = Router();

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 40);
}

const registerSchema = z.object({
  company_name:  z.string().min(2).max(100),
  email:         z.string().email(),
  password:      z.string().min(8),
  phone:         z.string().max(20).optional(),
  industry:      z.string().max(60).optional(),
  employee_count_estimate: z.coerce.number().int().min(1).max(10000).optional(),
});

// POST /api/company/register
companyRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
      return;
    }
    const { company_name, email, password, phone, industry } = parsed.data;
    const lowerEmail = email.trim().toLowerCase();

    const existing = await query('SELECT id FROM companies WHERE email = $1', [lowerEmail]);
    if (existing.rows.length) {
      res.status(409).json({ error: 'EMAIL_EXISTS', message: 'A company account with this email already exists.' });
      return;
    }

    const starterPlan = await query<{ id: number }>('SELECT id FROM subscription_plans WHERE slug = $1', ['starter']);
    const planId = starterPlan.rows[0]?.id ?? null;

    const hash = await bcrypt.hash(password, 10);
    let slug = slugify(company_name);

    // Ensure unique slug
    const slugCheck = await query<{ count: string }>('SELECT COUNT(*) AS count FROM companies WHERE slug = $1', [slug]);
    if (Number(slugCheck.rows[0]?.count) > 0) {
      slug = `${slug}-${Date.now().toString(36)}`;
    }

    const company = await query(
      `INSERT INTO companies (name, slug, email, password_hash, phone, industry, plan_id,
                              trial_ends_at, plan_expires_at, email_verified)
       VALUES ($1,$2,$3,$4,$5,$6,$7, NOW() + INTERVAL '14 days', NOW() + INTERVAL '14 days', FALSE)
       RETURNING id, name, slug, email, phone, industry, plan_id, trial_ends_at, is_active, created_at`,
      [company_name.trim(), slug, lowerEmail, hash, phone ?? null, industry ?? null, planId]
    );

    const c = company.rows[0];

    // Seed default leave types for new company
    const leaveTypes = [
      ['Casual Leave', 'CL', 12], ['Sick Leave', 'SL', 12], ['Earned Leave', 'EL', 15],
    ];
    for (const [name, code, days] of leaveTypes) {
      await query(
        `INSERT INTO leave_types (company_id, name, code, max_days_per_year)
         VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
        [c.id, name, code, days]
      );
    }

    let verificationSent = false;
    try {
      const issued = await issueVerificationCode(lowerEmail, company_name.trim());
      verificationSent = issued.sent;
    } catch (error) {
      if (!(error instanceof VerificationError)) throw error;
    }

    res.status(201).json({
      message: 'Company registered successfully. Check your email for the 6-digit verification code.',
      verification_required: true,
      verification_sent: verificationSent,
      company: { id: c.id, name: c.name, slug: c.slug, email: c.email, trial_ends_at: c.trial_ends_at },
    });
  })
);

// POST /api/company/login
companyRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as { email: string; password: string };
    if (!email || !password) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Email and password are required.' });
      return;
    }
    const lowerEmail = String(email).trim().toLowerCase();
    const result = await query<{
      id: number; email: string; password_hash: string; name: string;
      is_active: boolean; plan_id: number; trial_ends_at: string; plan_expires_at: string; email_verified: boolean;
    }>('SELECT * FROM companies WHERE email = $1', [lowerEmail]);

    const company = result.rows[0];
    const ok = company ? await bcrypt.compare(password, company.password_hash) : false;

    if (!company || !ok) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' });
      return;
    }
    if (!company.is_active) {
      res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'This company account has been deactivated.' });
      return;
    }
    if (!company.email_verified) {
      try {
        await issueVerificationCode(lowerEmail, company.name);
      } catch (error) {
        if (!(error instanceof VerificationError)) throw error;
      }
      res.status(403).json({
        error: 'EMAIL_NOT_VERIFIED',
        message: `Verify your email to continue. Enter the 6-digit code we sent to ${lowerEmail}.`,
        email: lowerEmail,
      });
      return;
    }

    // Check subscription is not expired (allow 3-day grace)
    const expiry = company.plan_expires_at ? new Date(company.plan_expires_at) : null;
    const isExpired = expiry ? expiry.getTime() < Date.now() - 3 * 86400000 : false;
    if (isExpired) {
      res.status(403).json({
        error: 'SUBSCRIPTION_EXPIRED',
        message: 'Your subscription has expired. Please renew to continue.',
        expired_at: expiry?.toISOString(),
      });
      return;
    }

    const planRes = await query('SELECT * FROM subscription_plans WHERE id = $1', [company.plan_id]);
    const plan = planRes.rows[0];

    const token = signToken({
      id: company.id,
      role: 'COMPANY_ADMIN',
      email: company.email,
      full_name: company.name,
    } as any);

    res.json({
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
  })
);

// GET /api/company/me
companyRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthedRequest, res) => {
    const user = req.user!;
    // Company admin is identified by role COMPANY_ADMIN — user.id IS the company id here
    const companyRes = await query(
      `SELECT c.*, sp.slug as plan_slug, sp.name as plan_name,
              sp.price_per_employee_per_month, sp.max_employees, sp.features
       FROM companies c
       LEFT JOIN subscription_plans sp ON sp.id = c.plan_id
       WHERE c.id = $1`,
      [user.id]
    );
    if (!companyRes.rows.length) {
      res.status(404).json({ error: 'COMPANY_NOT_FOUND' });
      return;
    }
    const c = companyRes.rows[0];
    const empCount = await query<{ count: string }>(
      'SELECT COUNT(*) AS count FROM users WHERE company_id = $1 AND is_active = TRUE AND role = \'EMPLOYEE\'',
      [user.id]
    );

    res.json({
      company: {
        ...c,
        active_employees: Number(empCount.rows[0]?.count ?? 0),
      },
    });
  })
);

// GET /api/company/plan — subscription plans list (public)
companyRouter.get(
  '/plans',
  asyncHandler(async (_req, res) => {
    const result = await query('SELECT * FROM subscription_plans WHERE is_active = TRUE ORDER BY price_per_employee_per_month ASC');
    res.json({ plans: result.rows });
  })
);
