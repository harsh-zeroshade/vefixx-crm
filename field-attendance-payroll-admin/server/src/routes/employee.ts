import { Router } from 'express';
import { query } from '../db.js';
import { asyncHandler, authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { calculateHourlyRate, getWorkingDaysInMonth } from '../utils/salary.js';
import { round } from '../utils/geo.js';

export const employeeRouter = Router();

// GET /api/employee/my-site — assigned site pin, radius, active shift status
employeeRouter.get(
  '/my-site',
  authenticate,
  requireRole('EMPLOYEE', 'ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const user = req.user!;
    let site = null;
    if (user.site_id) {
      const siteRes = await query('SELECT * FROM geofence_sites WHERE id = $1', [user.site_id]);
      site = siteRes.rows[0] ?? null;
    }
    const activeRes = await query('SELECT * FROM attendance_logs WHERE user_id = $1 AND status = \'PUNCHED_IN\' ORDER BY punch_in_time DESC LIMIT 1', [user.id]);
    const active = activeRes.rows[0] ?? null;
    const now = new Date();
    const workingDays = getWorkingDaysInMonth(now.getUTCFullYear(), now.getUTCMonth() + 1);
    const hourlyRate = calculateHourlyRate(user.monthly_base_salary, workingDays, user.standard_shift_hours);

    res.json({
      employee: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        employee_code: user.employee_code,
        monthly_base_salary: user.monthly_base_salary,
        standard_shift_hours: user.standard_shift_hours,
        site_id: user.site_id,
        // Mobile app reads hourlyRate from employee object
        hourly_rate: hourlyRate,
        hourlyRate: hourlyRate,
        name: user.full_name,
        role: user.role,
        phone: user.phone,
        bank_account: (user as any).bank_account ?? null,
        bank_ifsc: (user as any).bank_ifsc ?? null,
        bank_account_name: (user as any).bank_account_name ?? null,
      },
      site: site
        ? {
            id: site.id,
            name: site.name,
            address: site.address,
            // Both lat/lng and latitude/longitude for cross-client compatibility
            lat: Number(site.latitude),
            lng: Number(site.longitude),
            latitude: Number(site.latitude),
            longitude: Number(site.longitude),
            allowed_radius_meters: Number(site.allowed_radius_meters),
            allowedRadiusMeters: Number(site.allowed_radius_meters),
            standard_shift_hours: Number(site.standard_shift_hours),
          }
        : null,
      active_shift: active
        ? {
            id: active.id,
            attendance_log_id: active.id,
            punch_in_time: active.punch_in_time,
            work_date: active.work_date,
            punch_in_distance_meters: active.punch_in_distance_meters === null ? null : Number(active.punch_in_distance_meters),
            break_hours: Number(active.break_hours),
          }
        : null,
      is_punched_in: Boolean(active),
      hourly_rate: hourlyRate,
      working_days_in_month: workingDays,
      month: now.toISOString().slice(0, 7),
      server_time: now.toISOString(),
      max_gps_accuracy_meters: 40,
      elapsed_hours: active ? round(Math.max(0, (now.getTime() - new Date(active.punch_in_time).getTime()) / 3600000), 2) : 0,
    });
  })
);

// PUT /api/employee/my-site — employee updates own bank details
employeeRouter.put(
  '/my-site',
  authenticate,
  requireRole('EMPLOYEE', 'ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const userId = req.user!.id;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const pickText = (value: unknown, upper = false) => {
      if (value === undefined) return undefined;
      if (value === null) return null;
      const text = String(value).trim();
      if (!text) return null;
      return upper ? text.toUpperCase() : text;
    };
    const bankAccount = pickText(body.bank_account);
    const bankIfsc = pickText(body.bank_ifsc, true);
    const bankAccountName = pickText(body.bank_account_name);
    if (bankAccount === undefined && bankIfsc === undefined && bankAccountName === undefined) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'No fields to update' });
      return;
    }
    if (typeof bankAccount === 'string' && !/^[0-9]{9,18}$/.test(bankAccount)) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Bank account number must be 9 to 18 digits' });
      return;
    }
    if (typeof bankIfsc === 'string' && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(bankIfsc)) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Enter a valid IFSC code' });
      return;
    }
    if (typeof bankAccountName === 'string' && !/^[A-Za-z][A-Za-z .'-]{1,99}$/.test(bankAccountName)) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Enter a valid full name' });
      return;
    }
    const updated = await query(
      `UPDATE users SET
        bank_account = COALESCE($1, bank_account),
        bank_ifsc = COALESCE($2, bank_ifsc),
        bank_account_name = COALESCE($3, bank_account_name)
       WHERE id = $4 RETURNING bank_account, bank_ifsc, bank_account_name`,
      [bankAccount ?? null, bankIfsc ?? null, bankAccountName ?? null, userId]
    );
    const row = updated.rows[0] ?? {};
    res.json({
      ok: true,
      employee: {
        bank_account: row.bank_account ?? null,
        bank_ifsc: row.bank_ifsc ?? null,
        bank_account_name: row.bank_account_name ?? null,
      },
    });
  })
);
