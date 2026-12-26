// Admin (Boss / HR) endpoints: attendance logs, live locations, payroll, sites, employees, dashboard.
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { config } from '../config.js';
import { asyncHandler, authenticate, requireRole, type AuthedRequest } from '../middleware/auth.js';
import { calculateHaversineDistance, round } from '../utils/geo.js';
import { calculateHourlyRate, getWorkingDaysInMonth, parseMonth, todayDateString } from '../utils/salary.js';

export const adminRouter = Router();
adminRouter.use(authenticate, requireRole('ADMIN'));

const siteSchema = z.object({
  name: z.string().min(2).max(80),
  address: z.string().max(200).optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  allowed_radius_meters: z.coerce.number().int().min(config.minRadiusMeters).max(config.maxRadiusMeters),
  standard_shift_hours: z.coerce.number().min(1).max(16).optional(),
  shift_start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  late_after_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  lunch_start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  lunch_end_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  shift_end_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  overtime_after_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional(),
  employee_ids: z.array(z.coerce.number().int().positive()).optional(),
});

async function enrichLogs(logs: Record<string, unknown>[]) {
  if (!logs.length) return [];
  const userIds = [...new Set(logs.map((l) => l.user_id))];
  const siteIds = [...new Set(logs.map((l) => l.site_id).filter((v) => v !== null && v !== undefined))];
  const [usersRes, sitesRes] = await Promise.all([
    query('SELECT id, full_name, email, employee_code FROM users WHERE id = ANY($1::int[])', [userIds]),
    siteIds.length ? query('SELECT * FROM geofence_sites WHERE id = ANY($1::int[])', [siteIds]) : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
  ]);
  const users = new Map(usersRes.rows.map((u) => [u.id, u]));
  const sites = new Map(sitesRes.rows.map((s) => [s.id, s]));
  return logs.map((log) => {
    const user = users.get(log.user_id);
    const site = log.site_id ? sites.get(log.site_id) : null;
    return {
      ...log,
      employee_name: user?.full_name ?? 'Unknown employee',
      employee_code: user?.employee_code ?? null,
      employee_email: user?.email ?? null,
      site_name: site?.name ?? 'Unassigned site',
      site_allowed_radius: site ? Number(site.allowed_radius_meters) : null,
      site_latitude: site ? Number(site.latitude) : null,
      site_longitude: site ? Number(site.longitude) : null,
    };
  });
}

// GET /api/admin/attendance-logs?from=&to=&employee_id=&site_id=&status=&month=YYYY-MM
adminRouter.get(
  '/attendance-logs',
  asyncHandler(async (req, res) => {
    const { from, to, employee_id, site_id, status, month } = req.query as Record<string, string | undefined>;
    const where: string[] = [];
    const params: unknown[] = [];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };
    if (month) {
      const parsed = parseMonth(month);
      if (!parsed) {
        res.status(400).json({ error: 'INVALID_MONTH', message: 'month must be YYYY-MM' });
        return;
      }
      add('work_date >= ?', `${month}-01`);
      add('work_date <= ?', new Date(Date.UTC(parsed.year, parsed.month, 0)).toISOString().slice(0, 10));
    }
    if (from) add('work_date >= ?', from);
    if (to) add('work_date <= ?', to);
    if (employee_id) add('user_id = ?', Number(employee_id));
    if (site_id) add('site_id = ?', Number(site_id));
    if (status) add('status = ?', status);
    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
    const sql = `SELECT * FROM attendance_logs ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY punch_in_time DESC LIMIT ${limit}`;
    const result = await query(sql, params);
    const logs = await enrichLogs(result.rows);
    res.json({ logs, count: logs.length });
  })
);

// GET /api/admin/live-locations
adminRouter.get(
  '/live-locations',
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const startOfToday = `${todayDateString(now)}T00:00:00.000Z`;
    const activeRes = await query('SELECT * FROM attendance_logs WHERE status = \'PUNCHED_IN\' ORDER BY punch_in_time DESC');
    const logs = activeRes.rows;
    if (!logs.length) {
      res.json({ active: [], generated_at: now.toISOString() });
      return;
    }
    const logIds = logs.map((l) => l.id);
    const userIds = [...new Set(logs.map((l) => l.user_id))];
    const siteIds = [...new Set(logs.map((l) => l.site_id).filter((v) => v !== null))];
    const [usersRes, sitesRes, pingsRes] = await Promise.all([
      query('SELECT id, full_name, employee_code, phone FROM users WHERE id = ANY($1::int[])', [userIds]),
      siteIds.length ? query('SELECT * FROM geofence_sites WHERE id = ANY($1::int[])', [siteIds]) : Promise.resolve({ rows: [] as Record<string, unknown>[] }),
      query('SELECT * FROM location_pings WHERE attendance_log_id = ANY($1::int[]) AND recorded_at >= $2 ORDER BY recorded_at ASC LIMIT 3000', [logIds, startOfToday]),
    ]);
    const users = new Map(usersRes.rows.map((u) => [u.id, u]));
    const sites = new Map(sitesRes.rows.map((s) => [s.id, s]));
    const pingsByLog = new Map<number, Record<string, unknown>[]>();
    for (const ping of pingsRes.rows) {
      const list = pingsByLog.get(ping.attendance_log_id) ?? [];
      list.push(ping);
      pingsByLog.set(ping.attendance_log_id, list);
    }

    const active = logs.map((log) => {
      const user = users.get(log.user_id);
      const site = log.site_id ? sites.get(log.site_id) : null;
      const pings = pingsByLog.get(log.id) ?? [];
      const lastPing = pings.length ? pings[pings.length - 1] : null;
      const latestLat = lastPing ? Number(lastPing.lat) : Number(log.punch_in_lat);
      const latestLng = lastPing ? Number(lastPing.lng) : Number(log.punch_in_lng);
      const distance = site ? round(calculateHaversineDistance(latestLat, latestLng, Number(site.latitude), Number(site.longitude)), 1) : null;
      const allowed = site ? Number(site.allowed_radius_meters) : null;
      const route = [
        { lat: Number(log.punch_in_lat), lng: Number(log.punch_in_lng), battery: null, recorded_at: log.punch_in_time, kind: 'punch_in' },
        ...pings.map((p) => ({ lat: Number(p.lat), lng: Number(p.lng), battery: p.battery === null ? null : Number(p.battery), recorded_at: p.recorded_at, kind: 'ping' })),
      ];
      return {
        attendance_id: log.id,
        user_id: log.user_id,
        full_name: user?.full_name ?? 'Unknown employee',
        employee_code: user?.employee_code ?? null,
        site_id: log.site_id,
        site_name: site?.name ?? 'Unassigned site',
        site_latitude: site ? Number(site.latitude) : null,
        site_longitude: site ? Number(site.longitude) : null,
        allowed_radius_meters: allowed,
        punch_in_time: log.punch_in_time,
        punch_in_distance_meters: log.punch_in_distance_meters === null ? null : Number(log.punch_in_distance_meters),
        punch_in_selfie_url: log.punch_in_selfie_url,
        last_ping: lastPing ? { lat: Number(lastPing.lat), lng: Number(lastPing.lng), battery: lastPing.battery === null ? null : Number(lastPing.battery), accuracy: lastPing.accuracy === null ? null : Number(lastPing.accuracy), recorded_at: lastPing.recorded_at } : null,
        latest_position: { lat: latestLat, lng: latestLng },
        distance_from_site_meters: distance,
        outside_geofence: distance !== null && allowed !== null ? distance > allowed : false,
        ping_count: pings.length,
        route,
      };
    });

    res.json({ active, generated_at: now.toISOString() });
  })
);

// GET /api/admin/payroll?month=YYYY-MM
adminRouter.get(
  '/payroll',
  asyncHandler(async (req, res) => {
    const month = String(req.query.month || todayDateString().slice(0, 7));
    const parsed = parseMonth(month);
    if (!parsed) {
      res.status(400).json({ error: 'INVALID_MONTH', message: 'month must be YYYY-MM' });
      return;
    }
    const monthStart = `${month}-01`;
    const monthEnd = new Date(Date.UTC(parsed.year, parsed.month, 0)).toISOString().slice(0, 10);
    const workingDays = getWorkingDaysInMonth(parsed.year, parsed.month);

    const [usersRes, logsRes, activeRes, sitesRes] = await Promise.all([
      query('SELECT id, full_name, email, employee_code, site_id, monthly_base_salary, standard_shift_hours, is_active, bank_account, bank_ifsc, bank_account_name FROM users WHERE role = \'EMPLOYEE\' ORDER BY full_name ASC'),
      query('SELECT * FROM attendance_logs WHERE work_date >= $1 AND work_date <= $2 AND status = \'COMPLETED\' ORDER BY work_date ASC', [monthStart, monthEnd]),
      query('SELECT DISTINCT user_id FROM attendance_logs WHERE status = \'PUNCHED_IN\' AND work_date >= $1 AND work_date <= $2', [monthStart, monthEnd]),
      query('SELECT id, name FROM geofence_sites'),
    ]);
    const siteNames = new Map<number, string>(sitesRes.rows.map((s) => [s.id, s.name]));
    const logsByUser = new Map<number, Record<string, unknown>[]>();
    for (const log of logsRes.rows) {
      const list = logsByUser.get(log.user_id) ?? [];
      list.push(log);
      logsByUser.set(log.user_id, list);
    }
    const activeUsers = new Set<number>(activeRes.rows.map((r) => r.user_id));

    const rows = usersRes.rows.map((u) => {
      const logs = logsByUser.get(u.id) ?? [];
      const standardShiftHours = Number(u.standard_shift_hours) || 8;
      const monthlyBaseSalary = Number(u.monthly_base_salary) || 0;
      const hourlyRate = calculateHourlyRate(monthlyBaseSalary, workingDays, standardShiftHours);
      const totalNetHours = round(logs.reduce((sum, l) => sum + (Number(l.net_working_hours) || 0), 0), 3);
      const totalBreakHours = round(logs.reduce((sum, l) => sum + (Number(l.break_hours) || 0), 0), 2);
      const earnedSalary = round(logs.reduce((sum, l) => sum + (Number(l.daily_earned_salary) || 0), 0), 2);
      const daysWorked = new Set(logs.map((l) => String(l.work_date).slice(0, 10))).size;
      return {
        user_id: u.id,
        full_name: u.full_name,
        email: u.email,
        employee_code: u.employee_code,
        is_active: u.is_active,
        site_id: u.site_id,
        site_name: u.site_id ? siteNames.get(u.site_id) ?? 'Unassigned site' : 'Unassigned site',
        bank_account: u.bank_account ?? null,
        bank_ifsc: u.bank_ifsc ?? null,
        bank_account_name: u.bank_account_name ?? null,
        monthly_base_salary: monthlyBaseSalary,
        standard_shift_hours: standardShiftHours,
        working_days_in_month: workingDays,
        hourly_rate: hourlyRate,
        days_worked: daysWorked,
        shifts_completed: logs.length,
        total_net_hours: totalNetHours,
        total_break_hours: totalBreakHours,
        avg_hours_per_day: daysWorked ? round(totalNetHours / daysWorked, 2) : 0,
        earned_salary: earnedSalary,
        active_shift_open: activeUsers.has(u.id),
      };
    });

    res.json({
      month,
      month_start: monthStart,
      month_end: monthEnd,
      working_days_in_month: workingDays,
      generated_at: new Date().toISOString(),
      rows,
      totals: {
        total_employees: rows.length,
        total_days_worked: rows.reduce((s, r) => s + r.days_worked, 0),
        total_net_hours: round(rows.reduce((s, r) => s + r.total_net_hours, 0), 2),
        total_earned_salary: round(rows.reduce((s, r) => s + r.earned_salary, 0), 2),
        total_base_salary: round(rows.reduce((s, r) => s + r.monthly_base_salary, 0), 2),
        employees_with_shifts: rows.filter((r) => r.shifts_completed > 0).length,
      },
    });
  })
);

// GET /api/admin/sites
adminRouter.get(
  '/sites',
  asyncHandler(async (_req, res) => {
    const [sitesRes, usersRes, activeRes] = await Promise.all([
      query('SELECT * FROM geofence_sites ORDER BY name ASC'),
      query('SELECT id, full_name, employee_code, email, site_id FROM users WHERE role = \'EMPLOYEE\' ORDER BY full_name ASC'),
      query('SELECT DISTINCT user_id FROM attendance_logs WHERE status = \'PUNCHED_IN\''),
    ]);
    const activeIds = new Set<number>(activeRes.rows.map((r) => r.user_id));
    const sites = sitesRes.rows.map((site) => {
      const assigned = usersRes.rows.filter((u) => u.site_id === site.id);
      return {
        ...site,
        latitude: Number(site.latitude),
        longitude: Number(site.longitude),
        allowed_radius_meters: Number(site.allowed_radius_meters),
        standard_shift_hours: Number(site.standard_shift_hours),
        assigned_count: assigned.length,
        active_count: assigned.filter((u) => activeIds.has(u.id)).length,
        assigned_employees: assigned.map((u) => ({ id: u.id, full_name: u.full_name, employee_code: u.employee_code, email: u.email })),
      };
    });
    res.json({ sites });
  })
);

async function syncAssignments(siteId: number, employeeIds: number[]) {
  const ids = [...new Set(employeeIds)];
  const current = await query<{ id: number }>('SELECT id FROM users WHERE site_id = $1 AND role = \'EMPLOYEE\'', [siteId]);
  const toRemove = current.rows.map((u) => u.id).filter((id) => !ids.includes(id));
  if (toRemove.length) await query('UPDATE users SET site_id = NULL WHERE id = ANY($1::int[])', [toRemove]);
  if (ids.length) await query('UPDATE users SET site_id = $1 WHERE id = ANY($2::int[])', [siteId, ids]);
}

// POST /api/admin/sites
adminRouter.post(
  '/sites',
  asyncHandler(async (req: AuthedRequest, res) => {
    const parsed = siteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
      return;
    }
    const input = parsed.data;
    const inserted = await query(
      `INSERT INTO geofence_sites (name, address, latitude, longitude, allowed_radius_meters, standard_shift_hours, created_by,
         shift_start_time, late_after_time, lunch_start_time, lunch_end_time, shift_end_time, overtime_after_time)
       VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8,'10:00'),COALESCE($9,'10:20'),COALESCE($10,'13:45'),COALESCE($11,'14:30'),COALESCE($12,'19:00'),COALESCE($13,'19:30')) RETURNING *`,
      [
        input.name.trim(), input.address ?? null, input.latitude, input.longitude, input.allowed_radius_meters, input.standard_shift_hours ?? 8, req.user!.id,
        input.shift_start_time ?? null, input.late_after_time ?? null, input.lunch_start_time ?? null, input.lunch_end_time ?? null, input.shift_end_time ?? null, input.overtime_after_time ?? null,
      ]
    );
    const site = inserted.rows[0];
    if (input.employee_ids) await syncAssignments(site.id, input.employee_ids);
    res.status(201).json({ site });
  })
);

// PUT /api/admin/sites
adminRouter.put(
  '/sites',
  asyncHandler(async (req, res) => {
    const id = Number(req.body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'A valid site id is required' });
      return;
    }
    const parsed = siteSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.issues });
      return;
    }
    const input = parsed.data;
    const updated = await query(
      `UPDATE geofence_sites SET name = COALESCE($1, name), address = COALESCE($2, address), latitude = COALESCE($3, latitude),
         longitude = COALESCE($4, longitude), allowed_radius_meters = COALESCE($5, allowed_radius_meters), standard_shift_hours = COALESCE($6, standard_shift_hours),
         shift_start_time = COALESCE($8, shift_start_time), late_after_time = COALESCE($9, late_after_time), lunch_start_time = COALESCE($10, lunch_start_time),
         lunch_end_time = COALESCE($11, lunch_end_time), shift_end_time = COALESCE($12, shift_end_time), overtime_after_time = COALESCE($13, overtime_after_time)
       WHERE id = $7 RETURNING *`,
      [
        input.name?.trim() ?? null, input.address ?? null, input.latitude ?? null, input.longitude ?? null, input.allowed_radius_meters ?? null, input.standard_shift_hours ?? null, id,
        input.shift_start_time ?? null, input.late_after_time ?? null, input.lunch_start_time ?? null, input.lunch_end_time ?? null, input.shift_end_time ?? null, input.overtime_after_time ?? null,
      ]
    );
    if (!updated.rows.length) {
      res.status(404).json({ error: 'SITE_NOT_FOUND', message: 'Site not found' });
      return;
    }
    if (input.employee_ids !== undefined) await syncAssignments(id, input.employee_ids);
    res.json({ site: updated.rows[0] });
  })
);

// DELETE /api/admin/sites?id=
adminRouter.delete(
  '/sites',
  asyncHandler(async (req, res) => {
    const id = Number(req.query.id ?? req.body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'A valid site id is required' });
      return;
    }
    await query('DELETE FROM geofence_sites WHERE id = $1', [id]);
    res.json({ ok: true, id });
  })
);

// GET /api/admin/employees
adminRouter.get(
  '/employees',
  asyncHandler(async (_req, res) => {
    const [usersRes, sitesRes, activeRes] = await Promise.all([
      query('SELECT id, email, full_name, role, phone, employee_code, bank_account, bank_ifsc, bank_account_name, site_id, monthly_base_salary, standard_shift_hours, is_active, created_at FROM users WHERE role = \'EMPLOYEE\' ORDER BY full_name ASC'),
      query('SELECT id, name FROM geofence_sites'),
      query('SELECT id, user_id, punch_in_time FROM attendance_logs WHERE status = \'PUNCHED_IN\''),
    ]);
    const siteNames = new Map<number, string>(sitesRes.rows.map((s) => [s.id, s.name]));
    const activeByUser = new Map<number, Record<string, unknown>>(activeRes.rows.map((l) => [l.user_id, l]));
    const employees = usersRes.rows.map((u) => ({
      ...u,
      monthly_base_salary: Number(u.monthly_base_salary),
      standard_shift_hours: Number(u.standard_shift_hours),
      site_name: u.site_id ? siteNames.get(u.site_id) ?? null : null,
      active_shift_id: activeByUser.get(u.id)?.id ?? null,
      active_punch_in_time: activeByUser.get(u.id)?.punch_in_time ?? null,
    }));
    res.json({ employees });
  })
);

// GET /api/admin/dashboard — KPI cards
adminRouter.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const today = todayDateString(now);
    const month = today.slice(0, 7);
    const workingDays = getWorkingDaysInMonth(now.getUTCFullYear(), now.getUTCMonth() + 1);
    const [usersRes, activeRes, alertsRes, todayLogsRes, monthLogsRes, sitesRes] = await Promise.all([
      query('SELECT id, full_name, site_id, monthly_base_salary, standard_shift_hours, is_active FROM users WHERE role = \'EMPLOYEE\''),
      query('SELECT * FROM attendance_logs WHERE status = \'PUNCHED_IN\''),
      query('SELECT * FROM geofence_alerts WHERE created_at >= $1 ORDER BY created_at DESC', [`${today}T00:00:00.000Z`]),
      query('SELECT * FROM attendance_logs WHERE work_date = $1', [today]),
      query('SELECT daily_earned_salary FROM attendance_logs WHERE work_date >= $1 AND work_date <= $2 AND status = \'COMPLETED\'', [`${month}-01`, today]),
      query('SELECT * FROM geofence_sites ORDER BY name ASC'),
    ]);
    const users = new Map<number, Record<string, unknown>>(usersRes.rows.map((u) => [u.id, u]));
    const completedToday = todayLogsRes.rows.filter((l) => l.status === 'COMPLETED');
    let accrued = completedToday.reduce((sum, l) => sum + (Number(l.daily_earned_salary) || 0), 0);
    for (const log of activeRes.rows) {
      const user = users.get(log.user_id);
      if (!user) continue;
      const hourly = calculateHourlyRate(Number(user.monthly_base_salary), workingDays, Number(user.standard_shift_hours) || 8);
      const elapsed = Math.max(0, (now.getTime() - new Date(log.punch_in_time).getTime()) / 3600000 - (Number(log.break_hours) || 0));
      accrued += elapsed * hourly;
    }
    const activeStaff = usersRes.rows.filter((u) => u.is_active !== false);
    const uniqueToday = new Set(todayLogsRes.rows.map((l) => l.user_id));

    // Latest stored location ping per active shift, so the dashboard map tracks live positions.
    const activeLogIds = activeRes.rows.map((l) => l.id);
    const latestPingsRes = activeLogIds.length > 0
      ? await query(
          `SELECT DISTINCT ON (attendance_log_id) lp.*
           FROM location_pings lp
           WHERE lp.attendance_log_id = ANY($1::int[])
           ORDER BY attendance_log_id, lp.recorded_at DESC`,
          [activeLogIds]
        )
      : { rows: [] as Record<string, unknown>[] };
    const latestPingByLog = new Map<number, Record<string, unknown>>(
      latestPingsRes.rows.map((p) => [Number(p.attendance_log_id), p])
    );

    // Compute active_outside_zone: staff currently punched in and outside their geofence
    let activeOutsideZone = 0;
    for (const log of activeRes.rows) {
      const site2 = log.site_id ? sitesRes.rows.find((s) => s.id === log.site_id) : null;
      const ping = latestPingByLog.get(Number(log.id));
      if (!site2 || !ping) continue;
      const dist = calculateHaversineDistance(Number(ping.lat), Number(ping.lng), Number(site2.latitude), Number(site2.longitude));
      if (dist > Number(site2.allowed_radius_meters)) activeOutsideZone++;
    }

    res.json({
      generated_at: now.toISOString(),
      today,
      month,
      kpis: {
        total_staff: activeStaff.length,
        total_employees: activeStaff.length,
        punched_in_now: activeRes.rows.length,
        alerts_today: alertsRes.rows.length,
        active_outside_zone: activeOutsideZone,
        today_accrued_payroll: round(accrued, 2),
        completed_today: completedToday.length,
        attendance_rate_today: activeStaff.length ? Math.round((uniqueToday.size / activeStaff.length) * 100) : 0,
        total_sites: sitesRes.rows.length,
        month_earned: round(monthLogsRes.rows.reduce((s, l) => s + (Number(l.daily_earned_salary) || 0), 0), 2),
        working_days_in_month: workingDays,
      },
      recent_alerts: alertsRes.rows.map((a) => ({
        ...a,
        employee_name: (users.get(a.user_id) as Record<string, unknown> | undefined)?.full_name ?? 'Unknown',
        site_name: sitesRes.rows.find((s) => s.id === a.site_id)?.name ?? '—',
      })).slice(0, 6),
      // Dashboard map: latest position per active staff member
      live_staff: activeRes.rows.map((log) => {
        const user2 = users.get(log.user_id) as Record<string, unknown> | undefined;
        const site3 = log.site_id ? sitesRes.rows.find((s) => s.id === log.site_id) : null;
        const ping = latestPingByLog.get(Number(log.id));
        const lat = ping ? Number(ping.lat) : Number(log.punch_in_lat) || 0;
        const lng = ping ? Number(ping.lng) : Number(log.punch_in_lng) || 0;
        const dist = site3 ? round(calculateHaversineDistance(lat, lng, Number(site3.latitude), Number(site3.longitude)), 1) : null;
        return {
          attendance_id: log.id,
          user_id: log.user_id,
          full_name: user2?.full_name ?? 'Unknown',
          employee_code: user2?.employee_code ?? null,
          site_id: log.site_id,
          site_name: site3?.name ?? '—',
          site_latitude: site3 ? Number(site3.latitude) : null,
          site_longitude: site3 ? Number(site3.longitude) : null,
          allowed_radius_meters: site3 ? Number(site3.allowed_radius_meters) : null,
          lat,
          lng,
          battery: ping && ping.battery !== null && ping.battery !== undefined ? Number(ping.battery) : null,
          last_ping_at: ping ? ping.recorded_at : log.punch_in_time,
          distance_from_site_meters: dist,
          outside_geofence: dist !== null && site3 ? dist > Number(site3.allowed_radius_meters) : false,
          punch_in_time: log.punch_in_time,
        };
      }),
      recent_activity: todayLogsRes.rows
        .sort((a, b) => new Date(b.punch_in_time).getTime() - new Date(a.punch_in_time).getTime())
        .slice(0, 10)
        .map((log) => {
          const user3 = users.get(log.user_id) as Record<string, unknown> | undefined;
          const site4 = log.site_id ? sitesRes.rows.find((s) => s.id === log.site_id) : null;
          return { ...log, employee_name: user3?.full_name ?? 'Unknown', employee_code: user3?.employee_code ?? null, site_name: site4?.name ?? '—' };
        }),
      sites_summary: sitesRes.rows.map((site5) => {
        const assignedCount = usersRes.rows.filter((u) => u.site_id === site5.id && u.is_active !== false).length;
        const activeCount = activeRes.rows.filter((l) => l.site_id === site5.id).length;
        const punchedToday = new Set(todayLogsRes.rows.filter((l) => l.site_id === site5.id).map((l) => l.user_id)).size;
        return {
          id: site5.id,
          name: site5.name,
          address: site5.address,
          latitude: Number(site5.latitude),
          longitude: Number(site5.longitude),
          allowed_radius_meters: Number(site5.allowed_radius_meters),
          assigned_count: assignedCount,
          active_count: activeCount,
          punched_today: punchedToday,
        };
      }),
    });
  })
);

// PUT /api/admin/employees — update an existing employee
adminRouter.put(
  '/employees',
  asyncHandler(async (req: AuthedRequest, res) => {
    const id = Number(req.body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'A valid employee id is required' });
      return;
    }
    const { full_name, phone, employee_code, bank_account, bank_ifsc, bank_account_name, site_id, monthly_base_salary, standard_shift_hours, is_active } = req.body as Record<string, unknown>;
    const updated = await query(
      `UPDATE users SET
        full_name = COALESCE($1, full_name),
        phone = COALESCE($2, phone),
        employee_code = COALESCE($3, employee_code),
        site_id = $4,
        monthly_base_salary = COALESCE($5, monthly_base_salary),
        standard_shift_hours = COALESCE($6, standard_shift_hours),
        is_active = COALESCE($7, is_active),
        bank_account = COALESCE($9, bank_account),
        bank_ifsc = COALESCE($10, bank_ifsc),
        bank_account_name = COALESCE($11, bank_account_name)
       WHERE id = $8 AND role = 'EMPLOYEE' RETURNING id, email, full_name, role, phone, employee_code, bank_account, bank_ifsc, bank_account_name, site_id, monthly_base_salary, standard_shift_hours, is_active, created_at`,
      [
        full_name ?? null,
        phone ?? null,
        employee_code ?? null,
        site_id !== undefined ? (site_id === null ? null : Number(site_id)) : undefined,
        monthly_base_salary !== undefined ? Number(monthly_base_salary) : null,
        standard_shift_hours !== undefined ? Number(standard_shift_hours) : null,
        is_active !== undefined ? Boolean(is_active) : null,
        id,
        typeof bank_account === 'string' && bank_account.trim() ? bank_account.trim() : null,
        typeof bank_ifsc === 'string' && bank_ifsc.trim() ? bank_ifsc.trim().toUpperCase() : null,
        typeof bank_account_name === 'string' && bank_account_name.trim() ? bank_account_name.trim() : null,
      ]
    );
    if (!updated.rows.length) {
      res.status(404).json({ error: 'EMPLOYEE_NOT_FOUND', message: 'Employee not found' });
      return;
    }
    const emp = updated.rows[0];
    res.json({ employee: { ...emp, monthly_base_salary: Number(emp.monthly_base_salary), standard_shift_hours: Number(emp.standard_shift_hours) } });
  })
);

// DELETE /api/admin/employees?id=
adminRouter.delete(
  '/employees',
  asyncHandler(async (req, res) => {
    const id = Number(req.query.id ?? req.body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'A valid employee id is required' });
      return;
    }
    // Soft-delete: set is_active = false
    await query('UPDATE users SET is_active = FALSE WHERE id = $1 AND role = \'EMPLOYEE\'', [id]);
    res.json({ ok: true, id });
  })
);

// GET /api/admin/geofence-alerts?limit=&scope=today|all
adminRouter.get(
  '/geofence-alerts',
  asyncHandler(async (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 500);
    const scope = req.query.scope === 'today' ? 'today' : 'all';
    const params: unknown[] = [];
    let where = '';
    if (scope === 'today') {
      const today = `${todayDateString()}T00:00:00.000Z`;
      params.push(today);
      where = 'WHERE ga.created_at >= $1';
    }
    const result = await query(
      `SELECT ga.*, u.full_name AS employee_name, u.employee_code, gs.name AS site_name
       FROM geofence_alerts ga
       LEFT JOIN users u ON u.id = ga.user_id
       LEFT JOIN geofence_sites gs ON gs.id = ga.site_id
       ${where}
       ORDER BY ga.created_at DESC
       LIMIT ${limit}`,
      params
    );
    res.json({ alerts: result.rows, count: result.rows.length });
  })
);

// GET /api/admin/attendance-logs — also support PUT and DELETE
adminRouter.put(
  '/attendance-logs',
  asyncHandler(async (req, res) => {
    const id = Number(req.body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'A valid log id is required' });
      return;
    }
    const breakHours = Number(req.body?.break_hours ?? 0);
    if (!Number.isFinite(breakHours) || breakHours < 0 || breakHours > 12) {
      res.status(400).json({ error: 'INVALID_BREAK_HOURS' });
      return;
    }
    const updated = await query('UPDATE attendance_logs SET break_hours = $1 WHERE id = $2 RETURNING *', [breakHours, id]);
    if (!updated.rows.length) {
      res.status(404).json({ error: 'LOG_NOT_FOUND' });
      return;
    }
    res.json({ log: updated.rows[0] });
  })
);

adminRouter.delete(
  '/attendance-logs',
  asyncHandler(async (req, res) => {
    const id = Number(req.query.id ?? req.body?.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'A valid log id is required' });
      return;
    }
    await query('DELETE FROM attendance_logs WHERE id = $1', [id]);
    res.json({ ok: true, id });
  })
);

// POST /api/admin/simulate-ping — inject a fake location ping for testing
adminRouter.post(
  '/simulate-ping',
  asyncHandler(async (req: AuthedRequest, res) => {
    const userId = Number(req.body?.user_id);
    const mode = String(req.body?.mode ?? 'inside');
    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'user_id required' });
      return;
    }
    const activeRes = await query('SELECT * FROM attendance_logs WHERE user_id = $1 AND status = \'PUNCHED_IN\' LIMIT 1', [userId]);
    if (!activeRes.rows.length) {
      res.json({ simulated: false, mode, rejected: true, message: 'Employee is not currently punched in' });
      return;
    }
    const log = activeRes.rows[0];
    const siteRes = log.site_id ? await query('SELECT * FROM geofence_sites WHERE id = $1', [log.site_id]) : { rows: [] as Record<string, unknown>[] };
    const site = siteRes.rows[0];
    if (!site) {
      res.json({ simulated: false, mode, rejected: true, message: 'No site assigned' });
      return;
    }
    const lat = Number(site.latitude);
    const lng = Number(site.longitude);
    const radius = Number(site.allowed_radius_meters);
    // Offset based on mode
    const offsets: Record<string, { northM: number; eastM: number }> = {
      inside: { northM: radius * 0.3, eastM: 0 },
      edge: { northM: radius * 0.95, eastM: 0 },
      outside: { northM: radius * 1.5, eastM: 0 },
    };
    const offset = offsets[mode] ?? offsets.inside;
    const simLat = lat + offset.northM / 111320;
    const simLng = lng + offset.eastM / (111320 * Math.cos((lat * Math.PI) / 180));
    const dist = round(calculateHaversineDistance(simLat, simLng, lat, lng), 1);
    const outside = dist > radius;
    const inserted = await query(
      `INSERT INTO location_pings (user_id, attendance_log_id, lat, lng, battery, accuracy, is_mocked, recorded_at) VALUES ($1,$2,$3,$4,$5,$6,FALSE,$7) RETURNING *`,
      [userId, log.id, simLat, simLng, 85, 8, new Date().toISOString()]
    );
    res.json({ simulated: true, mode, rejected: false, ping: inserted.rows[0], distance_meters: dist, allowed_radius: radius, outside_geofence: outside });
  })
);
