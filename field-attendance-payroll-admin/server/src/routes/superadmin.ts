/**
 * Super Admin routes — VeFixx platform owner only.
 * POST /api/super/login
 * GET  /api/super/companies
 * PUT  /api/super/companies/:id/plan
 * GET  /api/super/stats
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db.js';
import { config } from '../config.js';
import { asyncHandler } from '../middleware/auth.js';

export const superAdminRouter = Router();

function signSuperToken(id: number, email: string) {
  return jwt.sign({ sub: id, role: 'SUPER_ADMIN', email }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

function requireSuperAdmin(req: any, res: any, next: any) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) { res.status(401).json({ error: 'UNAUTHORIZED' }); return; }
  try {
    const payload = jwt.verify(token, config.jwtSecret) as any;
    if (payload.role !== 'SUPER_ADMIN') { res.status(403).json({ error: 'FORBIDDEN' }); return; }
    req.superAdmin = payload;
    next();
  } catch {
    res.status(401).json({ error: 'INVALID_TOKEN' });
  }
}

// POST /api/super/login
superAdminRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as { email: string; password: string };
    const result = await query<{ id: number; email: string; password_hash: string; full_name: string; is_active: boolean }>(
      'SELECT * FROM super_admins WHERE email = $1',
      [String(email).trim().toLowerCase()]
    );
    const admin = result.rows[0];
    const ok = admin ? await bcrypt.compare(password, admin.password_hash) : false;
    if (!admin || !ok || !admin.is_active) {
      res.status(401).json({ error: 'INVALID_CREDENTIALS' });
      return;
    }
    res.json({
      token: signSuperToken(admin.id, admin.email),
      admin: { id: admin.id, email: admin.email, full_name: admin.full_name },
    });
  })
);

// GET /api/super/stats
superAdminRouter.get('/stats', requireSuperAdmin, asyncHandler(async (_req, res) => {
  const [companies, users, revenue, active] = await Promise.all([
    query<{ count: string }>('SELECT COUNT(*) AS count FROM companies'),
    query<{ count: string }>('SELECT COUNT(*) AS count FROM users WHERE role = \'EMPLOYEE\''),
    query<{ total: string }>('SELECT COALESCE(SUM(amount),0) AS total FROM billing_invoices WHERE status = \'paid\''),
    query<{ count: string }>('SELECT COUNT(*) AS count FROM companies WHERE is_active = TRUE AND plan_expires_at > NOW()'),
  ]);
  res.json({
    total_companies: Number(companies.rows[0]?.count),
    total_employees: Number(users.rows[0]?.count),
    total_revenue:   Number(revenue.rows[0]?.total),
    active_subscriptions: Number(active.rows[0]?.count),
  });
}));

// GET /api/super/companies
superAdminRouter.get('/companies', requireSuperAdmin, asyncHandler(async (req: any, res) => {
  const page  = Math.max(1, Number(req.query.page  ?? 1));
  const limit = Math.min(100, Math.max(10, Number(req.query.limit ?? 20)));
  const offset = (page - 1) * limit;

  const result = await query(
    `SELECT c.id, c.name, c.email, c.slug, c.phone, c.industry, c.is_active,
            c.trial_ends_at, c.plan_expires_at, c.created_at,
            sp.slug AS plan_slug, sp.name AS plan_name,
            (SELECT COUNT(*) FROM users WHERE company_id = c.id AND role = 'EMPLOYEE') AS employee_count
     FROM companies c
     LEFT JOIN subscription_plans sp ON sp.id = c.plan_id
     ORDER BY c.created_at DESC
     LIMIT $1 OFFSET $2`,
    [limit, offset]
  );
  const total = await query<{ count: string }>('SELECT COUNT(*) AS count FROM companies');
  res.json({ companies: result.rows, total: Number(total.rows[0]?.count), page, limit });
}));

// PUT /api/super/companies/:id/plan
superAdminRouter.put('/companies/:id/plan', requireSuperAdmin, asyncHandler(async (req: any, res) => {
  const id = Number(req.params.id);
  const { plan_slug, months = 12 } = req.body as { plan_slug: string; months?: number };

  const planRes = await query<{ id: number }>('SELECT id FROM subscription_plans WHERE slug = $1', [plan_slug]);
  if (!planRes.rows.length) {
    res.status(404).json({ error: 'PLAN_NOT_FOUND' });
    return;
  }
  const planId = planRes.rows[0].id;
  const expiry = new Date();
  expiry.setMonth(expiry.getMonth() + Number(months));

  await query(
    'UPDATE companies SET plan_id = $1, plan_expires_at = $2, is_active = TRUE WHERE id = $3',
    [planId, expiry.toISOString(), id]
  );
  res.json({ ok: true, plan_slug, expires_at: expiry.toISOString() });
}));

// PUT /api/super/companies/:id/toggle
superAdminRouter.put('/companies/:id/toggle', requireSuperAdmin, asyncHandler(async (req: any, res) => {
  const id = Number(req.params.id);
  const result = await query(
    'UPDATE companies SET is_active = NOT is_active WHERE id = $1 RETURNING id, is_active',
    [id]
  );
  res.json({ ok: true, ...result.rows[0] });
}));
