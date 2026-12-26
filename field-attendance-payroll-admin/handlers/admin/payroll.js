import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { parseMonth, monthRange, calculateHourlyRate, todayDateString } from '../../lib/api/salary.js';
import { round } from '../../lib/api/geo.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    const month = String(req.query?.month || todayDateString().slice(0, 7));
    if (!parseMonth(month)) return sendError(res, 400, 'INVALID_MONTH', { message: 'month must be formatted as YYYY-MM' });
    const range = monthRange(month);

    const [usersRes, logsRes, activeRes, sitesRes] = await Promise.all([
      supabase.from('users').select('id, full_name, email, employee_code, site_id, monthly_base_salary, standard_shift_hours, is_active, bank_account, bank_ifsc, bank_account_name').eq('role', 'EMPLOYEE').eq('company_id', cid).order('full_name', { ascending: true }),
      supabase.from('attendance_logs').select('*').eq('company_id', cid).gte('work_date', range.start).lte('work_date', range.end).eq('status', 'COMPLETED').order('work_date', { ascending: true }).limit(3000),
      supabase.from('attendance_logs').select('id, user_id, work_date').eq('company_id', cid).eq('status', 'PUNCHED_IN').gte('work_date', range.start).lte('work_date', range.end),
      supabase.from('geofence_sites').select('id, name').eq('company_id', cid),
    ]);
    if (usersRes.error) throw usersRes.error;
    if (logsRes.error) throw logsRes.error;
    if (activeRes.error) throw activeRes.error;
    if (sitesRes.error) throw sitesRes.error;

    const siteMap = new Map((sitesRes.data || []).map((s) => [s.id, s.name]));
    const logsByUser = new Map();
    for (const log of logsRes.data || []) {
      if (!logsByUser.has(log.user_id)) logsByUser.set(log.user_id, []);
      logsByUser.get(log.user_id).push(log);
    }
    const activeUserIds = new Set((activeRes.data || []).map((l) => l.user_id));

    const rows = (usersRes.data || []).map((u) => {
      const logs = logsByUser.get(u.id) || [];
      const standardShiftHours = Number(u.standard_shift_hours) || 8;
      const monthlyBaseSalary = Number(u.monthly_base_salary) || 0;
      const hourlyRate = calculateHourlyRate(monthlyBaseSalary, range.working_days, standardShiftHours);
      const totalNetHours = round(logs.reduce((sum, l) => sum + (Number(l.net_working_hours) || 0), 0), 3);
      const totalBreakHours = round(logs.reduce((sum, l) => sum + (Number(l.break_hours) || 0), 0), 2);
      const earnedSalary = round(logs.reduce((sum, l) => sum + (Number(l.daily_earned_salary) || 0), 0), 2);
      const daysWorked = new Set(logs.map((l) => l.work_date)).size;
      return {
        user_id: u.id,
        full_name: u.full_name,
        email: u.email,
        employee_code: u.employee_code,
        is_active: u.is_active !== false,
        site_id: u.site_id,
        site_name: u.site_id ? siteMap.get(u.site_id) || 'Unassigned site' : 'Unassigned site',
        bank_account: u.bank_account || null,
        bank_ifsc: u.bank_ifsc || null,
        bank_account_name: u.bank_account_name || null,
        monthly_base_salary: monthlyBaseSalary,
        standard_shift_hours: standardShiftHours,
        working_days_in_month: range.working_days,
        hourly_rate: hourlyRate,
        days_worked: daysWorked,
        shifts_completed: logs.length,
        total_net_hours: totalNetHours,
        total_break_hours: totalBreakHours,
        avg_hours_per_day: daysWorked ? round(totalNetHours / daysWorked, 2) : 0,
        earned_salary: earnedSalary,
        active_shift_open: activeUserIds.has(u.id),
      };
    });

    const totals = {
      total_employees: rows.length,
      total_days_worked: rows.reduce((s, r) => s + r.days_worked, 0),
      total_net_hours: round(rows.reduce((s, r) => s + r.total_net_hours, 0), 2),
      total_earned_salary: round(rows.reduce((s, r) => s + r.earned_salary, 0), 2),
      total_base_salary: round(rows.reduce((s, r) => s + r.monthly_base_salary, 0), 2),
      employees_with_shifts: rows.filter((r) => r.shifts_completed > 0).length,
    };

    return res.status(200).json({
      month,
      month_start: range.start,
      month_end: range.end,
      working_days_in_month: range.working_days,
      generated_at: new Date().toISOString(),
      rows,
      totals,
    });
  } catch (err) {
    console.error('[admin/payroll] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
