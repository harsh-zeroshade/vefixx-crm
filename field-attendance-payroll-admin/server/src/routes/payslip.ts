/**
 * Payroll & payslip generation with Indian statutory deductions.
 *
 * PF  : Employee 12% of Basic, Employer 12% of Basic (capped at ₹1,800/mo)
 * ESI : Employee 0.75%, Employer 3.25% — only if gross ≤ ₹21,000/mo
 * PT  : Professional Tax — ₹200/mo if gross > ₹10,000 (Maharashtra/Karnataka approx)
 */
import { Router } from 'express';
import { query } from '../db.js';
import { asyncHandler, authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { getWorkingDaysInMonth, parseMonth } from '../utils/salary.js';
import { round } from '../utils/geo.js';

export const payslipRouter = Router();
payslipRouter.use(authenticate);

function getCompanyId(req: AuthedRequest): number | null {
  return (req.user as any)?.company_id ?? null;
}

async function resolveCompanyId(req: AuthedRequest): Promise<number | null> {
  const fromToken = (req.user as any)?.company_id;
  if (fromToken) return Number(fromToken);
  if (req.user?.id) {
    const result = await query<{ company_id: number | null }>(
      'SELECT company_id FROM users WHERE id = $1', [req.user.id]
    );
    if (result.rows[0]?.company_id) return result.rows[0].company_id;
  }
  return null;
}

/** Compute Indian statutory deductions from gross salary. */
function computeDeductions(gross: number, basic: number, daysWorked: number, workingDays: number) {
  const ratio = workingDays > 0 ? Math.min(daysWorked / workingDays, 1) : 1;
  const prorata = round(gross * ratio, 2);
  const proBasic = round(basic * ratio, 2);

  // PF — 12% of basic, employer contribution capped at ₹1,800
  const pfEmployee = round(proBasic * 0.12, 2);
  const pfEmployer = Math.min(round(proBasic * 0.12, 2), 1800);

  // ESI — only if gross ≤ ₹21,000
  const esiEmployee = prorata <= 21000 ? round(prorata * 0.0075, 2) : 0;
  const esiEmployer = prorata <= 21000 ? round(prorata * 0.0325, 2) : 0;

  // Professional Tax (simplified — ₹200 if gross > ₹10,000)
  const professionalTax = prorata > 10000 ? 200 : 0;

  const totalDeductions = round(pfEmployee + esiEmployee + professionalTax, 2);
  const netSalary = round(prorata - totalDeductions, 2);

  return {
    gross: prorata,
    basic: proBasic,
    hra: round(proBasic * 0.4, 2),              // HRA = 40% of basic
    other_allowances: round(prorata - proBasic - proBasic * 0.4, 2),
    pf_employee: pfEmployee,
    pf_employer: pfEmployer,
    esi_employee: esiEmployee,
    esi_employer: esiEmployer,
    professional_tax: professionalTax,
    tds: 0,
    other_deductions: 0,
    total_deductions: totalDeductions,
    net_salary: netSalary,
  };
}

// POST /api/payroll/generate — ADMIN generates payslips for a month
payslipRouter.post(
  '/generate',
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const { month } = req.body as { month: string }; // 'YYYY-MM'
    const cid = await resolveCompanyId(req);
    if (!cid) { res.status(400).json({ error: 'NO_COMPANY' }); return; }

    const parsed = parseMonth(month);
    if (!parsed) { res.status(400).json({ error: 'INVALID_MONTH', message: 'month must be YYYY-MM' }); return; }

    const monthDate = `${month}-01`;
    const workingDays = getWorkingDaysInMonth(parsed.year, parsed.month);

    // Get all active employees for this company
    const empRes = await query(
      'SELECT * FROM users WHERE company_id = $1 AND role = \'EMPLOYEE\' AND is_active = TRUE',
      [cid]
    );

    const monthStart = `${month}-01`;
    const monthEnd   = new Date(Date.UTC(parsed.year, parsed.month, 0)).toISOString().slice(0, 10);

    // Get attendance for each employee this month
    const attRes = await query(
      `SELECT user_id, COUNT(DISTINCT work_date) AS days_worked
       FROM attendance_logs
       WHERE company_id = $1 AND work_date >= $2 AND work_date <= $3
         AND status = 'COMPLETED'
       GROUP BY user_id`,
      [cid, monthStart, monthEnd]
    );
    const daysMap = new Map<number, number>(attRes.rows.map(r => [r.user_id, Number(r.days_worked)]));

    const payslips: Record<string, unknown>[] = [];
    for (const emp of empRes.rows) {
      const gross = Number(emp.monthly_base_salary) || 0;
      const basic = round(gross * 0.5, 2); // Basic = 50% of gross (CTC)
      const daysWorked = daysMap.get(emp.id) ?? 0;

      const dec = computeDeductions(gross, basic, daysWorked, workingDays);

      const upserted = await query(
        `INSERT INTO payslips
           (company_id, user_id, month, days_worked, working_days,
            gross_salary, basic_salary, hra, other_allowances,
            pf_employee, pf_employer, esi_employee, esi_employer,
            professional_tax, tds, other_deductions, total_deductions, net_salary, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'draft')
         ON CONFLICT (user_id, month) DO UPDATE SET
           days_worked=$4, working_days=$5, gross_salary=$6, basic_salary=$7, hra=$8,
           other_allowances=$9, pf_employee=$10, pf_employer=$11, esi_employee=$12,
           esi_employer=$13, professional_tax=$14, tds=$15, other_deductions=$16,
           total_deductions=$17, net_salary=$18, status='draft', generated_at=NOW()
         RETURNING *`,
        [
          cid, emp.id, monthDate, daysWorked, workingDays,
          dec.gross, dec.basic, dec.hra, dec.other_allowances,
          dec.pf_employee, dec.pf_employer, dec.esi_employee, dec.esi_employer,
          dec.professional_tax, dec.tds, dec.other_deductions,
          dec.total_deductions, dec.net_salary,
        ]
      );
      payslips.push({ employee: { id: emp.id, full_name: emp.full_name, employee_code: emp.employee_code }, ...upserted.rows[0] });
    }

    res.json({ month, working_days: workingDays, payslips_generated: payslips.length, payslips });
  })
);

// GET /api/payroll/payslips?month=&user_id=
payslipRouter.get(
  '/payslips',
  asyncHandler(async (req: AuthedRequest, res) => {
    const cid = await resolveCompanyId(req);
    if (!cid) { res.status(400).json({ error: 'NO_COMPANY' }); return; }

    const month = req.query.month as string | undefined;
    const userId = req.query.user_id ? Number(req.query.user_id) : null;

    const params: unknown[] = [cid];
    const where: string[] = ['p.company_id = $1'];

    if (month) { params.push(`${month}-01`); where.push(`p.month = $${params.length}`); }
    if (userId) { params.push(userId); where.push(`p.user_id = $${params.length}`); }
    if (req.user!.role === 'EMPLOYEE') { params.push(req.user!.id); where.push(`p.user_id = $${params.length}`); }

    const result = await query(
      `SELECT p.*, u.full_name AS employee_name, u.employee_code, u.designation,
              u.pan_number, u.bank_account, u.bank_ifsc, u.pf_number, u.esi_number
       FROM payslips p JOIN users u ON u.id = p.user_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.month DESC, u.full_name ASC`,
      params
    );
    res.json({ payslips: result.rows, count: result.rows.length });
  })
);

// PUT /api/payroll/approve — ADMIN approves payslips
payslipRouter.put(
  '/approve',
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const { month, user_ids } = req.body as { month: string; user_ids?: number[] };
    const cid = await resolveCompanyId(req);
    if (!cid || !month) { res.status(400).json({ error: 'VALIDATION_ERROR' }); return; }

    const monthDate = `${month}-01`;
    let result;
    if (user_ids?.length) {
      result = await query(
        `UPDATE payslips SET status = 'approved'
         WHERE company_id = $1 AND month = $2 AND user_id = ANY($3::int[]) AND status = 'draft'
         RETURNING id`,
        [cid, monthDate, user_ids]
      );
    } else {
      result = await query(
        `UPDATE payslips SET status = 'approved'
         WHERE company_id = $1 AND month = $2 AND status = 'draft'
         RETURNING id`,
        [cid, monthDate]
      );
    }
    res.json({ approved: result.rows.length });
  })
);

// GET /api/payroll/summary?month=  — payroll summary for admin
payslipRouter.get(
  '/summary',
  requireRole('ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const cid = await resolveCompanyId(req);
    if (!cid) { res.status(400).json({ error: 'NO_COMPANY' }); return; }

    const month = (req.query.month as string) || new Date().toISOString().slice(0, 7);
    const monthDate = `${month}-01`;

    const result = await query(
      `SELECT
         COUNT(*) AS total_employees,
         SUM(net_salary) AS total_net,
         SUM(gross_salary) AS total_gross,
         SUM(pf_employee + pf_employer) AS total_pf,
         SUM(esi_employee + esi_employer) AS total_esi,
         SUM(professional_tax) AS total_pt,
         SUM(days_worked) AS total_days_worked,
         COUNT(*) FILTER (WHERE status = 'approved') AS approved_count,
         COUNT(*) FILTER (WHERE status = 'paid') AS paid_count
       FROM payslips WHERE company_id = $1 AND month = $2`,
      [cid, monthDate]
    );
    res.json({ month, summary: result.rows[0] });
  })
);
