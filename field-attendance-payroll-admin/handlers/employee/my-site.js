import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { getActiveShift, punchInLateMinutes, punchOutOvertimeMinutes, officeHoursForSite } from '../../lib/api/attendance-core.js';
import { getWorkingDaysInMonth, calculateHourlyRate, todayDateString } from '../../lib/api/salary.js';
import { round } from '../../lib/api/geo.js';

const bankDetailsSchema = z.object({
  bank_account: z.string().trim().regex(/^$|^[0-9]{9,18}$/, 'Account number must be 9 to 18 digits').optional().nullable(),
  bank_ifsc: z.string().trim().regex(/^$|^[A-Za-z]{4}0[A-Za-z0-9]{6}$/, 'IFSC code must be 11 characters, e.g. SBIN0001234').optional().nullable().transform((v) => (v ? v.toUpperCase() : v)),
  bank_account_name: z.string().trim().regex(/^$|^[A-Za-z][A-Za-z .'-]{1,99}$/, 'Full name can use letters, spaces, dot and hyphen only').optional().nullable(),
});

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'PUT') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE', 'ADMIN']);
    if (!user) return;

    if (req.method === 'PUT') {
      const parsed = bankDetailsSchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const updates = {};
      for (const key of ['bank_account', 'bank_ifsc', 'bank_account_name']) {
        if (input[key] !== undefined) updates[key] = input[key] ? input[key] : null;
      }
      if (Object.keys(updates).length === 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'No fields to update' });
      const { data: updated, error: updateErr } = await supabase
        .from('users')
        .update(updates)
        .eq('id', user.id)
        .select('bank_account, bank_ifsc, bank_account_name')
        .maybeSingle();
      if (updateErr) throw updateErr;
      return res.status(200).json({
        ok: true,
        employee: {
          bank_account: updated?.bank_account ?? null,
          bank_ifsc: updated?.bank_ifsc ?? null,
          bank_account_name: updated?.bank_account_name ?? null,
        },
      });
    }

    const now = new Date();
    const workingDays = getWorkingDaysInMonth(now.getUTCFullYear(), now.getUTCMonth() + 1);
    const shiftHours = Number(user.standard_shift_hours) || 8;
    const hourlyRate = calculateHourlyRate(user.monthly_base_salary, workingDays, shiftHours);
    const monthStart = `${todayDateString(now).slice(0, 7)}-01`;

    // Site, open shift and this month's logs are fetched in one round-trip.
    const [siteRes, active, monthLogsRes] = await Promise.all([
      user.site_id
        ? supabase.from('geofence_sites').select('*').eq('id', user.site_id).maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      getActiveShift(user.id),
      supabase
        .from('attendance_logs')
        .select('punch_in_time, punch_out_time, punch_in_late_minutes, punch_out_overtime_minutes')
        .eq('user_id', user.id)
        .gte('work_date', monthStart)
        .limit(500),
    ]);
    if (siteRes.error) throw siteRes.error;
    const site = siteRes.data || null;
    const monthLogs = monthLogsRes.data;
    let lateCount = 0;
    let overtimeCount = 0;
    let lateMinutes = 0;
    let overtimeMinutes = 0;
    for (const log of monthLogs || []) {
      const storedLate = Number(log.punch_in_late_minutes) || 0;
      const late = storedLate > 0 ? storedLate : log.punch_in_time ? punchInLateMinutes(new Date(log.punch_in_time), site) : 0;
      if (late > 0) {
        lateCount += 1;
        lateMinutes += late;
      }
      const storedOvertime = Number(log.punch_out_overtime_minutes) || 0;
      const overtime = storedOvertime > 0 ? storedOvertime : log.punch_out_time ? punchOutOvertimeMinutes(new Date(log.punch_out_time), site) : 0;
      if (overtime > 0) {
        overtimeCount += 1;
        overtimeMinutes += overtime;
      }
    }

    return res.status(200).json({
      employee: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        employee_code: user.employee_code,
        phone: user.phone || null,
        role: user.role || 'EMPLOYEE',
        designation: user.designation || null,
        bank_account: user.bank_account || null,
        bank_ifsc: user.bank_ifsc || null,
        bank_account_name: user.bank_account_name || null,
        monthly_base_salary: Number(user.monthly_base_salary) || 0,
        standard_shift_hours: shiftHours,
        site_id: user.site_id,
        must_change_password: user.must_change_password === true,
        face_enrolled: Array.isArray(user.face_descriptor) && user.face_descriptor.length > 0,
        face_enrolled_at: user.face_enrolled_at ?? null,
      },
      site: site
        ? {
            id: site.id,
            name: site.name,
            address: site.address,
            latitude: Number(site.latitude),
            longitude: Number(site.longitude),
            allowed_radius_meters: Number(site.allowed_radius_meters),
            standard_shift_hours: Number(site.standard_shift_hours) || shiftHours,
            ...officeHoursForSite(site),
          }
        : null,
      active_shift: active
        ? {
            id: active.id,
            attendance_log_id: active.id,
            punch_in_time: active.punch_in_time,
            work_date: active.work_date,
            punch_in_distance_meters: active.punch_in_distance_meters,
            break_hours: Number(active.break_hours) || 0,
          }
        : null,
      is_punched_in: Boolean(active),
      attendance_summary: {
        month: todayDateString(now).slice(0, 7),
        late_count: lateCount,
        overtime_count: overtimeCount,
        late_minutes: lateMinutes,
        overtime_minutes: overtimeMinutes,
      },
      hourly_rate: hourlyRate,
      working_days_in_month: workingDays,
      month: now.toISOString().slice(0, 7),
      server_time: now.toISOString(),
      max_gps_accuracy_meters: 40,
      elapsed_hours: active ? round(Math.max(0, (now.getTime() - new Date(active.punch_in_time).getTime()) / 3600000), 2) : 0,
    });
  } catch (err) {
    console.error('[employee/my-site] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
