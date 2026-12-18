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
