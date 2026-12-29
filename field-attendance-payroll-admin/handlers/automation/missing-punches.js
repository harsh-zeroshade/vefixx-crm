// GET /api/automation/missing-punches?type=in|out&send=1
// type=in  -> active employees with no attendance log today (and not on approved leave)
// type=out -> employees still punched in (no punch-out yet)
import supabase from '../db-client.js';
import { sendError } from '../../lib/api/http.js';
import { guardAutomation, istDateString, emailShell, tableHtml, trySendMail, escapeHtml } from '../../lib/api/automation.js';

function istTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
  } catch {
    return String(iso);
  }
}

export default async function handler(req, res) {
  if (!guardAutomation(req, res)) return;
  try {
    const type = String(req.query?.type || 'out').toLowerCase() === 'in' ? 'in' : 'out';
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query?.date || '')) ? String(req.query.date) : istDateString();
    const shouldSend = String(req.query?.send || '') === '1' || String(req.query?.send || '') === 'true';

    const [companiesRes, usersRes, todayLogsRes, activeRes, leavesRes] = await Promise.all([
      supabase.from('companies').select('id, name, email').eq('is_active', true),
      supabase.from('users').select('id, full_name, employee_code, company_id, is_active').eq('role', 'EMPLOYEE'),
      supabase.from('attendance_logs').select('user_id, company_id').eq('work_date', date).limit(5000),
      supabase
        .from('attendance_logs')
        .select('id, user_id, company_id, punch_in_time, work_date')
        .eq('status', 'PUNCHED_IN')
        .limit(2000),
      supabase.from('leave_requests').select('user_id, company_id').eq('status', 'approved').lte('from_date', date).gte('to_date', date),
    ]);
    for (const r of [companiesRes, usersRes, todayLogsRes, activeRes, leavesRes]) {
      if (r.error) throw r.error;
    }

    const users = usersRes.data || [];
    const todayUserIds = new Set((todayLogsRes.data || []).map((l) => l.user_id));
    const onLeave = new Set((leavesRes.data || []).map((l) => l.user_id));
    const activeLogs = activeRes.data || [];
    const emails = [];

    const companies = await Promise.all((companiesRes.data || []).map(async (company) => {
      const staff = users.filter((u) => u.company_id === company.id && u.is_active !== false);
      let rows = [];
      if (type === 'in') {
        rows = staff
          .filter((u) => !todayUserIds.has(u.id) && !onLeave.has(u.id))
          .map((u) => ({
            user_id: u.id,
            full_name: u.full_name,
            employee_code: u.employee_code || '—',
            issue: 'No punch-in today',
          }));
      } else {
        const staffMap = new Map(staff.map((u) => [u.id, u]));
        rows = activeLogs
          .filter((l) => l.company_id === company.id && staffMap.has(l.user_id))
          .map((l) => ({
            user_id: l.user_id,
            full_name: staffMap.get(l.user_id).full_name,
            employee_code: staffMap.get(l.user_id).employee_code || '—',
            issue: `Punched in at ${istTime(l.punch_in_time)} IST`,
            punch_in_time: l.punch_in_time,
          }));
      }

      if (shouldSend && company.email && rows.length > 0) {
        const title = type === 'in' ? `No punch-in today — ${date}` : `Punch-out pending — ${date}`;
        const html = emailShell(
          title,
          `<p style="font-size:14px;line-height:1.6;color:#334155">Hello ${escapeHtml(company.name)}, the following employees need a reminder.</p>
          ${tableHtml(
            ['Employee', 'Code', type === 'in' ? 'Status' : 'Detail'],
            rows.map((r) => [r.full_name, r.employee_code, r.issue])
          )}
          <p style="margin-top:16px;font-size:13px;color:#546A85">${
            type === 'in'
              ? 'Ask them to punch in from the VeFixx employee app. Employees on approved leave are not listed.'
              : 'Ask them to punch out from the app so salary and hours are calculated correctly.'
          }</p>`
        );
        const mail = await trySendMail({ to: company.email, subject: `VeFixx reminder: ${title}`, html });
        emails.push({ company_id: company.id, to: company.email, delivered: mail.delivered, error: mail.error });
      }
      return {
        company_id: company.id,
        company_name: company.name,
        admin_email: company.email,
        count: rows.length,
        employees: rows,
      };
    }));

    return res.status(200).json({
      report: 'missing-punches',
      type,
      date,
      generated_at: new Date().toISOString(),
      total: companies.reduce((s, c) => s + c.count, 0),
      companies,
      emails,
    });
  } catch (err) {
    console.error('[automation/missing-punches] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
