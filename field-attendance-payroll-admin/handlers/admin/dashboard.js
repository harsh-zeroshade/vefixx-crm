import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { enrichLogs, enrichAlerts } from '../../lib/api/enrich.js';
import { calculateHaversineDistance, round } from '../../lib/api/geo.js';
import { getWorkingDaysInMonth, calculateHourlyRate, todayDateString } from '../../lib/api/salary.js';
import { isLunchBreak, punchInLateMinutes, punchOutOvertimeMinutes, computeAbsentState } from '../../lib/api/attendance-core.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    const now = new Date();
    const lunchBreak = isLunchBreak(now);
    const today = todayDateString(now);
    const startOfToday = `${today}T00:00:00.000Z`;
    const month = today.slice(0, 7);
    const monthStart = `${month}-01`;
    const workingDays = getWorkingDaysInMonth(now.getUTCFullYear(), now.getUTCMonth() + 1);

    const [usersRes, activeRes, alertsRes, todayLogsRes, monthLogsRes, sitesRes, holidaysRes] = await Promise.all([
      supabase.from('users').select('id, full_name, email, employee_code, site_id, monthly_base_salary, standard_shift_hours, is_active').eq('role', 'EMPLOYEE').eq('company_id', cid),
      supabase.from('attendance_logs').select('*').eq('status', 'PUNCHED_IN').eq('company_id', cid).order('punch_in_time', { ascending: false }),
      supabase.from('geofence_alerts').select('*').eq('company_id', cid).gte('created_at', startOfToday).order('created_at', { ascending: false }).limit(100),
      supabase.from('attendance_logs').select('*').eq('company_id', cid).eq('work_date', today).order('punch_in_time', { ascending: false }),
      supabase.from('attendance_logs').select('user_id, daily_earned_salary, status, net_working_hours').eq('company_id', cid).gte('work_date', monthStart).lte('work_date', today).eq('status', 'COMPLETED').limit(3000),
      supabase.from('geofence_sites').select('*').eq('company_id', cid).order('name', { ascending: true }),
      supabase.from('holidays').select('id, name, date, is_optional').eq('company_id', cid).gte('date', today).order('date', { ascending: true }).limit(5),
    ]);
    for (const r of [usersRes, activeRes, alertsRes, todayLogsRes, monthLogsRes, sitesRes, holidaysRes]) {
      if (r.error) throw r.error;
    }

    const employees = usersRes.data || [];
    const activeLogs = activeRes.data || [];
    const todayLogs = todayLogsRes.data || [];
    const sites = sitesRes.data || [];
    const alerts = alertsRes.data || [];
    const holidays = holidaysRes.data || [];
    const employeeIds = employees.map((u) => u.id);

    // Run the ping query and both enrichment joins in parallel.
    const [pingsRes, recentAlerts, enrichedToday] = await Promise.all([
      employeeIds.length
        ? supabase
            .from('location_pings')
            .select('*')
            .in('user_id', employeeIds)
            .gte('recorded_at', startOfToday)
            .order('recorded_at', { ascending: true })
            .limit(3000)
        : Promise.resolve({ data: [], error: null }),
      enrichAlerts(alerts.slice(0, 6)),
      enrichLogs(todayLogs.slice(0, 12)),
    ]);
    if (pingsRes.error) throw pingsRes.error;
    const pings = pingsRes.data || [];

    const userMap = new Map(employees.map((u) => [u.id, u]));
    const siteMap = new Map(sites.map((s) => [s.id, s]));
    const activeStaff = employees.filter((u) => u.is_active !== false);

    // 2:00 PM IST rule: active employees with no punch-in today are marked absent after 2 PM.
    const absentState = computeAbsentState({
      employees: activeStaff,
      presentUserIds: new Set(todayLogs.map((l) => l.user_id)),
      now,
      holidayDates: holidays.map((h) => h.date),
    });
    const absentStaff = absentState.absent.map((u) => ({
      id: u.id,
      full_name: u.full_name,
      employee_code: u.employee_code || null,
      site_id: u.site_id ?? null,
      site_name: u.site_id ? siteMap.get(u.site_id)?.name || null : null,
    }));

    // Today's accrued payroll = completed shifts today + live accrual for active shifts
    const lateToday = todayLogs.filter((l) => {
      if (Number(l.punch_in_late_minutes) > 0) return true;
      return Boolean(l.punch_in_time) && punchInLateMinutes(new Date(l.punch_in_time), siteMap.get(l.site_id) || null) > 0;
    }).length;
    const overtimeToday = todayLogs.filter((l) => {
      if (Number(l.punch_out_overtime_minutes) > 0) return true;
      return l.status === 'COMPLETED' && Boolean(l.punch_out_time) && punchOutOvertimeMinutes(new Date(l.punch_out_time), siteMap.get(l.site_id) || null) > 0;
    }).length;
    const completedToday = todayLogs.filter((l) => l.status === 'COMPLETED');
    const completedEarned = completedToday.reduce((sum, l) => sum + (Number(l.daily_earned_salary) || 0), 0);
    let liveAccrual = 0;
    const liveStaff = [];
    const activeIds = new Set(activeLogs.map((l) => l.id));
    const pingsByLog = new Map();
    for (const p of pings) {
      if (!activeIds.has(p.attendance_log_id)) continue;
      if (!pingsByLog.has(p.attendance_log_id)) pingsByLog.set(p.attendance_log_id, []);
      pingsByLog.get(p.attendance_log_id).push(p);
    }
    let activeOutsideZone = 0;
    for (const log of activeLogs) {
      const user = userMap.get(log.user_id);
      const site = log.site_id ? siteMap.get(log.site_id) : null;
      if (user) {
        const hourly = calculateHourlyRate(user.monthly_base_salary, workingDays, Number(user.standard_shift_hours) || 8);
        const elapsed = Math.max(0, (now.getTime() - new Date(log.punch_in_time).getTime()) / 3600000 - (Number(log.break_hours) || 0));
        liveAccrual += elapsed * hourly;
      }
      const logPings = pingsByLog.get(log.id) || [];
      const last = logPings.length ? logPings[logPings.length - 1] : null;
      const lat = last ? Number(last.lat) : Number(log.punch_in_lat);
      const lng = last ? Number(last.lng) : Number(log.punch_in_lng);
      const distance = site ? round(calculateHaversineDistance(lat, lng, Number(site.latitude), Number(site.longitude)), 1) : null;
      const outside = site && distance !== null ? !lunchBreak && distance > Number(site.allowed_radius_meters) : false;
      if (outside) activeOutsideZone += 1;
      liveStaff.push({
        attendance_id: log.id,
        user_id: log.user_id,
        full_name: user?.full_name || 'Unknown employee',
        employee_code: user?.employee_code || null,
        site_id: log.site_id,
        site_name: site?.name || 'Unassigned site',
        site_latitude: site ? Number(site.latitude) : null,
        site_longitude: site ? Number(site.longitude) : null,
        allowed_radius_meters: site ? Number(site.allowed_radius_meters) : null,
        lat,
        lng,
        battery: last?.battery ?? null,
        last_ping_at: last?.recorded_at || log.punch_in_time,
        distance_from_site_meters: distance,
        outside_geofence: outside,
        punch_in_time: log.punch_in_time,
      });
    }

    const todayAccrued = round(completedEarned + liveAccrual, 2);
    const uniqueToday = new Set(todayLogs.map((l) => l.user_id));
    const attendanceRate = activeStaff.length ? Math.round((uniqueToday.size / activeStaff.length) * 100) : 0;
    const monthEarned = round((monthLogsRes.data || []).reduce((s, l) => s + (Number(l.daily_earned_salary) || 0), 0), 2);

    const recentActivity = enrichedToday
      .map((l) => ({
        ...l,
        last_event_at: l.punch_out_time && new Date(l.punch_out_time) > new Date(l.punch_in_time) ? l.punch_out_time : l.punch_in_time,
      }))
      .sort((a, b) => new Date(b.last_event_at).getTime() - new Date(a.last_event_at).getTime())
      .slice(0, 7);

    const sitesSummary = sites.map((s) => {
      const assigned = employees.filter((u) => u.site_id === s.id);
      return {
        id: s.id,
        name: s.name,
        address: s.address,
        latitude: Number(s.latitude),
        longitude: Number(s.longitude),
        allowed_radius_meters: Number(s.allowed_radius_meters),
        assigned_count: assigned.length,
        active_count: activeLogs.filter((l) => l.site_id === s.id).length,
        punched_today: new Set(todayLogs.filter((l) => l.site_id === s.id).map((l) => l.user_id)).size,
      };
    });

    return res.status(200).json({
      generated_at: now.toISOString(),
      today,
      month,
      kpis: {
        total_staff: activeStaff.length,
        total_employees: employees.length,
        punched_in_now: activeLogs.length,
        alerts_today: alerts.length,
        active_outside_zone: activeOutsideZone,
        today_accrued_payroll: todayAccrued,
        completed_today: completedToday.length,
        attendance_rate_today: attendanceRate,
        total_sites: sites.length,
        month_earned: monthEarned,
        working_days_in_month: workingDays,
        late_today: lateToday,
        overtime_today: overtimeToday,
        absent_today: absentState.absent.length,
        not_punched_today: absentState.not_punched_in.length,
        absent_marked: absentState.marked,
        absent_reason: absentState.reason,
        absent_cutoff: '14:00',
      },
      absent_staff: absentStaff,
      live_staff: liveStaff,
      recent_alerts: recentAlerts,
      recent_activity: recentActivity,
      sites_summary: sitesSummary,
      upcoming_holidays: holidays,
    });
  } catch (err) {
    console.error('[admin/dashboard] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
