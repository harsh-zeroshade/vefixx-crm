import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { enrichLogs, enrichLog, fetchUsersByIds, fetchSitesByIds } from '../../lib/api/enrich.js';
import { parseMonth, monthRange, computeSalaryBreakdown } from '../../lib/api/salary.js';
import { round } from '../../lib/api/geo.js';
import { computeAbsentState, istDateOf } from '../../lib/api/attendance-core.js';

const updateSchema = z.object({
  id: z.coerce.number().int().positive(),
  break_hours: z.coerce.number().min(0, 'Break hours cannot be negative').max(12, 'Break hours cannot exceed 12'),
});

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    if (req.method === 'GET') {
      const { from, to, employee_id, site_id, status, month, limit } = req.query || {};
      let query = supabase.from('attendance_logs').select('*').eq('company_id', cid).order('punch_in_time', { ascending: false });

      let rangeStart = from ? String(from) : null;
      let rangeEnd = to ? String(to) : null;
      if (month) {
        const range = monthRange(String(month));
        if (!range) return sendError(res, 400, 'INVALID_MONTH', { message: 'month must be formatted as YYYY-MM' });
        query = query.gte('work_date', range.start).lte('work_date', range.end);
        rangeStart = range.start;
        rangeEnd = range.end;
      }
      if (from) query = query.gte('work_date', String(from));
      if (to) query = query.lte('work_date', String(to));
      if (employee_id) query = query.eq('user_id', Number(employee_id));
      if (site_id) query = query.eq('site_id', Number(site_id));
      if (status) query = query.eq('status', String(status));
      const max = Math.min(Math.max(Number(limit) || 200, 1), 500);
      query = query.limit(max);

      // 2:00 PM rule: add synthetic ABSENT rows for today's staff who have not punched in.
      const today = istDateOf();
      const todayInRange = (!rangeStart || rangeStart <= today) && (!rangeEnd || rangeEnd >= today);
      const includeAbsent = todayInRange && (!status || status === 'ABSENT');

      const [logsRes, absentInfo] = await Promise.all([
        query,
        includeAbsent
          ? (async () => {
              const [empsRes, holRes, todayLogsRes] = await Promise.all([
                supabase
                  .from('users')
                  .select('id, full_name, email, employee_code, site_id, is_active')
                  .eq('role', 'EMPLOYEE')
                  .eq('company_id', cid)
                  .eq('is_active', true),
                supabase.from('holidays').select('date').eq('company_id', cid).eq('date', today).limit(1),
                supabase.from('attendance_logs').select('user_id').eq('company_id', cid).eq('work_date', today),
              ]);
              if (empsRes.error) throw empsRes.error;
              if (holRes.error) throw holRes.error;
              if (todayLogsRes.error) throw todayLogsRes.error;
              return {
                employees: empsRes.data || [],
                holidays: (holRes.data || []).map((h) => h.date),
                present: new Set((todayLogsRes.data || []).map((l) => l.user_id)),
              };
            })()
          : Promise.resolve(null),
      ]);
      if (logsRes.error) throw logsRes.error;
      let logs = await enrichLogs(logsRes.data || []);

      if (absentInfo) {
        let staff = absentInfo.employees;
        if (employee_id) staff = staff.filter((u) => u.id === Number(employee_id));
        if (site_id) staff = staff.filter((u) => u.site_id === Number(site_id));
        const state = computeAbsentState({
          employees: staff,
          presentUserIds: absentInfo.present,
          now: new Date(),
          holidayDates: absentInfo.holidays,
        });
        if (state.marked) {
          const siteIds = [...new Set(staff.map((u) => u.site_id).filter((v) => v !== null && v !== undefined))];
          const siteMap = siteIds.length ? await fetchSitesByIds(siteIds) : new Map();
          const absentRows = state.absent.map((u) => {
            const site = u.site_id ? siteMap.get(u.site_id) : null;
            return {
              id: -Number(u.id),
              company_id: cid,
              user_id: u.id,
              site_id: u.site_id ?? null,
              work_date: state.date,
              status: 'ABSENT',
              punch_in_time: null,
              punch_in_lat: null,
              punch_in_lng: null,
              punch_in_distance_meters: null,
              punch_in_accuracy: null,
              punch_in_selfie_url: null,
              punch_out_time: null,
              punch_out_lat: null,
              punch_out_lng: null,
              punch_out_distance_meters: null,
              punch_out_accuracy: null,
              punch_out_selfie_url: null,
              break_hours: 0,
              net_working_hours: 0,
              hourly_rate: null,
              daily_earned_salary: 0,
              created_at: null,
              is_synthetic: true,
              employee_name: u.full_name || 'Unknown employee',
              employee_code: u.employee_code || null,
              employee_email: u.email || null,
              site_name: site?.name || 'Unassigned site',
              site_allowed_radius: site ? Number(site.allowed_radius_meters) : null,
              site_latitude: site ? Number(site.latitude) : null,
              site_longitude: site ? Number(site.longitude) : null,
            };
          });
          logs = status === 'ABSENT' ? absentRows : [...logs, ...absentRows];
          logs.sort((a, b) => {
            const byDate = String(b.work_date).slice(0, 10).localeCompare(String(a.work_date).slice(0, 10));
            if (byDate !== 0) return byDate;
            if (a.status === 'ABSENT' && b.status !== 'ABSENT') return -1;
            if (b.status === 'ABSENT' && a.status !== 'ABSENT') return 1;
            return String(b.punch_in_time || '').localeCompare(String(a.punch_in_time || ''));
          });
        } else if (status === 'ABSENT') {
          logs = [];
        }
      }
      return res.status(200).json({ logs, count: logs.length, absent_cutoff: '14:00 IST' });
    }

    if (req.method === 'PUT') {
      const parsed = updateSchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const { id, break_hours } = parsed.data;

      const { data: log, error: logErr } = await supabase.from('attendance_logs').select('*').eq('id', id).eq('company_id', cid).maybeSingle();
      if (logErr) throw logErr;
      if (!log) return sendError(res, 404, 'LOG_NOT_FOUND', { message: 'Attendance log not found' });

      const updates = { break_hours: round(break_hours, 2) };
      if (log.punch_out_time) {
        const users = await fetchUsersByIds([log.user_id]);
        const user = users.get(log.user_id);
        const breakdown = computeSalaryBreakdown({
          monthlyBaseSalary: Number(user?.monthly_base_salary) || 0,
          standardShiftHours: Number(user?.standard_shift_hours) || 8,
          punchInTime: log.punch_in_time,
          punchOutTime: log.punch_out_time,
          breakHours: break_hours,
        });
        updates.net_working_hours = breakdown.net_working_hours;
        updates.hourly_rate = breakdown.hourly_rate;
        updates.daily_earned_salary = breakdown.daily_earned_salary;
      }

      const { data: updated, error: updateErr } = await supabase.from('attendance_logs').update(updates).eq('id', id).eq('company_id', cid).select('*').single();
      if (updateErr) throw updateErr;
      const [users, sites] = await Promise.all([fetchUsersByIds([updated.user_id]), fetchSitesByIds([updated.site_id])]);
      return res.status(200).json({ log: enrichLog(updated, users, sites) });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query?.id ?? req.body?.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid log id is required' });
      const { error } = await supabase.from('attendance_logs').delete().eq('id', id).eq('company_id', cid);
      if (error) throw error;
      return res.status(200).json({ ok: true, id });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[admin/attendance-logs] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
