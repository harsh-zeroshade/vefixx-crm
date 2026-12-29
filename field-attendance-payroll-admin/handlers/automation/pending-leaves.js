// GET /api/automation/pending-leaves?hours=24&send=1
// Lists leave requests waiting for approval longer than N hours and optionally emails the admin.
import supabase from '../db-client.js';
import { sendError } from '../../lib/api/http.js';
import { guardAutomation, emailShell, tableHtml, trySendMail, escapeHtml } from '../../lib/api/automation.js';

export default async function handler(req, res) {
  if (!guardAutomation(req, res)) return;
  try {
    const hours = Math.min(Math.max(Number(req.query?.hours) || 24, 0), 168);
    const shouldSend = String(req.query?.send || '') === '1' || String(req.query?.send || '') === 'true';
    const cutoff = new Date(Date.now() - hours * 3_600_000).toISOString();

    const [leavesRes, companiesRes, usersRes, typesRes] = await Promise.all([
      supabase
        .from('leave_requests')
        .select('id, company_id, user_id, leave_type_id, from_date, to_date, total_days, reason, created_at')
        .eq('status', 'pending')
        .lte('created_at', cutoff)
        .order('created_at', { ascending: true })
        .limit(1000),
      supabase.from('companies').select('id, name, email').eq('is_active', true),
      supabase.from('users').select('id, full_name, employee_code'),
      supabase.from('leave_types').select('id, name, code'),
    ]);
    for (const r of [leavesRes, companiesRes, usersRes, typesRes]) {
      if (r.error) throw r.error;
    }

    const userMap = new Map((usersRes.data || []).map((u) => [u.id, u]));
    const typeMap = new Map((typesRes.data || []).map((t) => [t.id, t]));
    const leaves = leavesRes.data || [];
    const emails = [];

    const companies = (
      await Promise.all(
        (companiesRes.data || []).map(async (company) => {
        const rows = leaves
          .filter((l) => l.company_id === company.id)
          .map((l) => ({
            id: l.id,
            employee_name: userMap.get(l.user_id)?.full_name || 'Unknown',
            employee_code: userMap.get(l.user_id)?.employee_code || '—',
            leave_type: typeMap.get(l.leave_type_id)?.name || 'Leave',
            from_date: l.from_date,
            to_date: l.to_date,
            total_days: Number(l.total_days) || 0,
            reason: l.reason || '',
            created_at: l.created_at,
            waiting_hours: Math.round((Date.now() - new Date(l.created_at).getTime()) / 3_600_000),
          }));
        if (rows.length === 0) return { company_id: company.id, company_name: company.name, admin_email: company.email, count: 0, requests: [] };

        if (shouldSend && company.email) {
          const html = emailShell(
            `${rows.length} leave request${rows.length === 1 ? '' : 's'} waiting for approval`,
            `<p style="font-size:14px;line-height:1.6;color:#334155">Hello ${escapeHtml(company.name)}, these requests have been pending for more than ${hours} hour${hours === 1 ? '' : 's'}.</p>
            ${tableHtml(
              ['Employee', 'Type', 'From', 'To', 'Days', 'Waiting'],
              rows.map((r) => [r.employee_name, r.leave_type, r.from_date, r.to_date, r.total_days, `${r.waiting_hours} h`])
            )}
            <p style="margin-top:16px;font-size:13px;color:#546A85">Open the Leave page in VeFixx HRMS to approve or reject.</p>`
          );
          const mail = await trySendMail({
            to: company.email,
            subject: `VeFixx: ${rows.length} leave request${rows.length === 1 ? '' : 's'} pending approval`,
            html,
          });
          emails.push({ company_id: company.id, to: company.email, delivered: mail.delivered, error: mail.error });
        }
        return { company_id: company.id, company_name: company.name, admin_email: company.email, count: rows.length, requests: rows };
        })
      )
    ).filter((c) => c.count > 0);

    return res.status(200).json({
      report: 'pending-leaves',
      older_than_hours: hours,
      generated_at: new Date().toISOString(),
      total: companies.reduce((s, c) => s + c.count, 0),
      companies,
      emails,
    });
  } catch (err) {
    console.error('[automation/pending-leaves] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
