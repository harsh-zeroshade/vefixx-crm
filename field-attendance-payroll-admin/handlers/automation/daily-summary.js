// GET /api/automation/daily-summary?date=YYYY-MM-DD&send=1
// Secret-protected report for n8n (or cron). With send=1 it emails each company admin.
import supabase from '../db-client.js';
import { sendError } from '../../lib/api/http.js';
import { guardAutomation, istDateString, emailShell, tableHtml, trySendMail, escapeHtml } from '../../lib/api/automation.js';

function prevDate(dateStr) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export default async function handler(req, res) {
  if (!guardAutomation(req, res)) return;
  try {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query?.date || '')) ? String(req.query.date) : istDateString();
    const shouldSend = String(req.query?.send || '') === '1' || String(req.query?.send || '') === 'true';

    const [companiesRes, plansRes, usersRes, logsRes, activeRes, alertsRes, leavesRes] = await Promise.all([
      supabase.from('companies').select('id, name, email, plan_id, plan_expires_at, trial_ends_at').eq('is_active', true),
      supabase.from('subscription_plans').select('id, name'),
      supabase.from('users').select('id, full_name, company_id, is_active').eq('role', 'EMPLOYEE'),
      supabase
        .from('attendance_logs')
        .select('user_id, company_id, status, punch_in_late_minutes, punch_out_overtime_minutes, daily_earned_salary')
        .eq('work_date', date)
        .limit(5000),
      supabase.from('attendance_logs').select('user_id, company_id').eq('status', 'PUNCHED_IN').limit(2000),
      supabase.from('geofence_alerts').select('id, company_id').gte('created_at', `${date}T00:00:00+05:30`).limit(5000),
      supabase.from('leave_requests').select('company_id').eq('status', 'pending').limit(5000),
    ]);
    for (const r of [companiesRes, plansRes, usersRes, logsRes, activeRes, alertsRes, leavesRes]) {
      if (r.error) throw r.error;
    }

    const planMap = new Map((plansRes.data || []).map((p) => [p.id, p.name]));
    const users = usersRes.data || [];
    const logs = logsRes.data || [];
    const active = activeRes.data || [];
    const alerts = alertsRes.data || [];
    const leaves = leavesRes.data || [];

    const emails = [];
    const companies = await Promise.all((companiesRes.data || []).map(async (company) => {
      const staff = users.filter((u) => u.company_id === company.id && u.is_active !== false);
      const staffIds = new Set(staff.map((u) => u.id));
      const cLogs = logs.filter((l) => l.company_id === company.id);
      const punchedIds = new Set(cLogs.filter((l) => staffIds.has(l.user_id)).map((l) => l.user_id));
      const absent = staff.filter((u) => !punchedIds.has(u.id));
      const row = {
        company_id: company.id,
        company_name: company.name,
        admin_email: company.email,
        plan: planMap.get(company.plan_id) || 'Starter',
        plan_expires_at: company.plan_expires_at,
        total_staff: staff.length,
        punched_today: punchedIds.size,
        completed_today: cLogs.filter((l) => l.status === 'COMPLETED').length,
        active_now: active.filter((l) => l.company_id === company.id).length,
        late_today: cLogs.filter((l) => (Number(l.punch_in_late_minutes) || 0) > 0).length,
        overtime_today: cLogs.filter((l) => (Number(l.punch_out_overtime_minutes) || 0) > 0).length,
        alerts_today: alerts.filter((a) => a.company_id === company.id).length,
        pending_leaves: leaves.filter((l) => l.company_id === company.id).length,
        earned_today: Number(cLogs.reduce((s, l) => s + (Number(l.daily_earned_salary) || 0), 0).toFixed(2)),
        absent_employees: absent.slice(0, 25).map((u) => u.full_name),
      };
      if (shouldSend && company.email && staff.length > 0) {
        const html = emailShell(
          `Daily attendance summary — ${date}`,
          `<p style="font-size:14px;line-height:1.6;color:#334155">Hello ${escapeHtml(company.name)}, here is today's attendance summary.</p>
          ${tableHtml(
            ['Metric', 'Value'],
            [
              ['Total staff', row.total_staff],
              ['Punched in today', row.punched_today],
              ['On shift now', row.active_now],
              ['Completed shifts', row.completed_today],
              ['Late arrivals', row.late_today],
              ['Overtime', row.overtime_today],
              ['Outside-zone alerts', row.alerts_today],
              ['Pending leave requests', row.pending_leaves],
              ['Earned today (INR)', row.earned_today.toFixed(2)],
            ]
          )}
          ${row.absent_employees.length ? `<p style="margin-top:16px;font-size:13px;color:#334155"><b>Not punched in today:</b> ${escapeHtml(row.absent_employees.join(', '))}</p>` : ''}`
        );
        const mail = await trySendMail({ to: company.email, subject: `VeFixx daily attendance summary — ${date}`, html });
        emails.push({ company_id: company.id, to: company.email, delivered: mail.delivered, error: mail.error });
      }
      return row;
    }));

    const totals = companies.reduce(
      (t, c) => ({
        total_staff: t.total_staff + c.total_staff,
        punched_today: t.punched_today + c.punched_today,
        active_now: t.active_now + c.active_now,
        late_today: t.late_today + c.late_today,
        overtime_today: t.overtime_today + c.overtime_today,
        alerts_today: t.alerts_today + c.alerts_today,
        pending_leaves: t.pending_leaves + c.pending_leaves,
        earned_today: Number((t.earned_today + c.earned_today).toFixed(2)),
      }),
      { total_staff: 0, punched_today: 0, active_now: 0, late_today: 0, overtime_today: 0, alerts_today: 0, pending_leaves: 0, earned_today: 0 }
    );

    return res.status(200).json({
      report: 'daily-summary',
      date,
      previous_date: prevDate(date),
      generated_at: new Date().toISOString(),
      totals,
      companies,
      emails,
    });
  } catch (err) {
    console.error('[automation/daily-summary] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
