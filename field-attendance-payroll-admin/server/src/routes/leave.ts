/**
 * Leave management routes (tenant-scoped).
 * All routes are under /api/leave/...
 */
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import {
  asyncHandler,
  authenticate,
  requireRole,
  type AuthedRequest,
} from '../middleware/auth.js';

export const leaveRouter = Router();
leaveRouter.use(authenticate);

// ── Helper: resolve company_id from token or DB lookup ───────────────────
// Handles both: users with company_id in JWT and legacy admin tokens without it.
async function resolveCompanyId(req: AuthedRequest): Promise<number | null> {
  const fromToken = (req.user as any)?.company_id;
  if (fromToken) return Number(fromToken);

  if (req.user?.id) {
    const result = await query<{ company_id: number | null }>(
      'SELECT company_id FROM users WHERE id = $1',
      [req.user.id]
    );
    if (result.rows[0]?.company_id) return result.rows[0].company_id;
  }
  return null;
}

// GET /api/leave/types
leaveRouter.get(
  '/types',
  asyncHandler(async (req: AuthedRequest, res) => {
    const cid = await resolveCompanyId(req);
    if (!cid) { res.status(400).json({ error: 'NO_COMPANY', message: 'No company assigned to this account.' }); return; }
    const result = await query('SELECT * FROM leave_types WHERE company_id = $1 ORDER BY name', [cid]);
    res.json({ leave_types: result.rows });
  })
);

// GET /api/leave/balance?user_id=&year=
leaveRouter.get(
  '/balance',
  asyncHandler(async (req: AuthedRequest, res) => {
    const cid = await resolveCompanyId(req);
    const userId = Number(req.query.user_id ?? req.user!.id);
    const year = Number(req.query.year ?? new Date().getFullYear());
    if (!cid) { res.status(400).json({ error: 'NO_COMPANY' }); return; }

    const result = await query(
      `SELECT lb.*, lt.name AS leave_type_name, lt.code
       FROM leave_balances lb
       JOIN leave_types lt ON lt.id = lb.leave_type_id
       WHERE lb.user_id = $1 AND lb.year = $2`,
      [userId, year]
    );
    res.json({ balances: result.rows, user_id: userId, year });
  })
);

// POST /api/leave/request
leaveRouter.post(
  '/request',
  requireRole('EMPLOYEE', 'ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const schema = z.object({
      leave_type_id: z.coerce.number().int().positive(),
      from_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      to_date:   z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      reason: z.string().max(500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
      return;
    }
    const { leave_type_id, from_date, to_date, reason } = parsed.data;
    const cid = await resolveCompanyId(req);
    if (!cid) { res.status(400).json({ error: 'NO_COMPANY' }); return; }

    const from = new Date(from_date);
    const to   = new Date(to_date);
    if (to < from) {
      res.status(400).json({ error: 'INVALID_DATES', message: 'to_date must be on or after from_date.' });
      return;
    }

    let totalDays = 0;
    const cursor = new Date(from);
    while (cursor <= to) {
      if (cursor.getDay() !== 0) totalDays += 1;
      cursor.setDate(cursor.getDate() + 1);
    }

    const inserted = await query(
      `INSERT INTO leave_requests (company_id, user_id, leave_type_id, from_date, to_date, total_days, reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [cid, req.user!.id, leave_type_id, from_date, to_date, totalDays, reason ?? null]
    );
    res.status(201).json({ leave_request: inserted.rows[0] });
  })
);

// GET /api/leave/requests?status=&user_id=
leaveRouter.get(
  '/requests',
  asyncHandler(async (req: AuthedRequest, res) => {
    const cid = await resolveCompanyId(req);
    if (!cid) { res.status(400).json({ error: 'NO_COMPANY', message: 'No company assigned to this account.' }); return; }

    const userId = req.query.user_id ? Number(req.query.user_id) : null;
    const status = req.query.status as string | undefined;

    const params: unknown[] = [cid];
    const where: string[] = ['lr.company_id = $1'];

    if (userId) { params.push(userId); where.push(`lr.user_id = $${params.length}`); }
    if (status && status !== 'all') { params.push(status); where.push(`lr.status = $${params.length}`); }

    if (req.user!.role === 'EMPLOYEE') {
      params.push(req.user!.id);
      where.push(`lr.user_id = $${params.length}`);
    }

    const result = await query(
      `SELECT lr.*, u.full_name AS employee_name, u.employee_code,
              lt.name AS leave_type_name, lt.code AS leave_type_code
       FROM leave_requests lr
       JOIN users u  ON u.id  = lr.user_id
       JOIN leave_types lt ON lt.id = lr.leave_type_id
       WHERE ${where.join(' AND ')}
       ORDER BY lr.created_at DESC
       LIMIT 200`,
      params
    );
    res.json({ requests: result.rows, count: result.rows.length });
  })
);

// PUT /api/leave/review — ADMIN only approve/reject
leaveRouter.put(
  '/review',
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const { id, status, note } = req.body as { id: number; status: 'approved' | 'rejected'; note?: string };
    if (!id || !['approved', 'rejected'].includes(status)) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'id and status (approved|rejected) required.' });
      return;
    }
    const updated = await query(
      `UPDATE leave_requests SET status = $1, reviewed_by = $2, reviewed_at = NOW(), review_note = $3
       WHERE id = $4 RETURNING *`,
      [status, req.user!.id, note ?? null, id]
    );
    if (!updated.rows.length) {
      res.status(404).json({ error: 'NOT_FOUND' });
      return;
    }

    if (status === 'approved') {
      const lr = updated.rows[0];
      const year = new Date(lr.from_date).getFullYear();
      await query(
        `INSERT INTO leave_balances (company_id, user_id, leave_type_id, year, allocated, used)
         VALUES ($1,$2,$3,$4, (SELECT max_days_per_year FROM leave_types WHERE id = $3), $5)
         ON CONFLICT (user_id, leave_type_id, year)
         DO UPDATE SET used = leave_balances.used + $5`,
        [lr.company_id, lr.user_id, lr.leave_type_id, year, Number(lr.total_days)]
      );
    }

    res.json({ leave_request: updated.rows[0] });
  })
);
