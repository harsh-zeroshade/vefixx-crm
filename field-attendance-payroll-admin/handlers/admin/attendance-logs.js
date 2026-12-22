import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { enrichLogs, enrichLog, fetchUsersByIds, fetchSitesByIds } from '../../lib/api/enrich.js';
import { parseMonth, monthRange, computeSalaryBreakdown } from '../../lib/api/salary.js';
import { round } from '../../lib/api/geo.js';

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

      if (month) {
        const range = monthRange(String(month));
        if (!range) return sendError(res, 400, 'INVALID_MONTH', { message: 'month must be formatted as YYYY-MM' });
        query = query.gte('work_date', range.start).lte('work_date', range.end);
      }
      if (from) query = query.gte('work_date', String(from));
      if (to) query = query.lte('work_date', String(to));
      if (employee_id) query = query.eq('user_id', Number(employee_id));
      if (site_id) query = query.eq('site_id', Number(site_id));
      if (status) query = query.eq('status', String(status));
      const max = Math.min(Math.max(Number(limit) || 200, 1), 500);
      query = query.limit(max);

      const { data, error } = await query;
      if (error) throw error;
      const logs = await enrichLogs(data || []);
      return res.status(200).json({ logs, count: logs.length });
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
