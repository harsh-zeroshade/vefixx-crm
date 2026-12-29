// GET /api/automation/trial-expiry?days=3&send=1
// Lists companies whose trial or paid plan ends within N days (or expired in the last 7 days).
import supabase from '../db-client.js';
import { sendError } from '../../lib/api/http.js';
import { guardAutomation, emailShell, tableHtml, trySendMail, escapeHtml } from '../../lib/api/automation.js';

export default async function handler(req, res) {
  if (!guardAutomation(req, res)) return;
  try {
    const days = Math.min(Math.max(Number(req.query?.days) || 3, 0), 30);
    const shouldSend = String(req.query?.send || '') === '1' || String(req.query?.send || '') === 'true';
    const now = Date.now();

    const [companiesRes, plansRes] = await Promise.all([
      supabase.from('companies').select('id, name, email, plan_id, plan_expires_at, trial_ends_at').eq('is_active', true),
      supabase.from('subscription_plans').select('id, name, price_per_employee_per_month'),
    ]);
    if (companiesRes.error) throw companiesRes.error;
    if (plansRes.error) throw plansRes.error;
    const planMap = new Map((plansRes.data || []).map((p) => [p.id, p]));

    const emails = [];
    const rows = [];
    for (const company of companiesRes.data || []) {
      const plan = planMap.get(company.plan_id) || null;
      const isPaid = (Number(plan?.price_per_employee_per_month) || 0) > 0;
      const expiryRaw = company.plan_expires_at || company.trial_ends_at;
      if (!expiryRaw) continue;
      const expiry = new Date(expiryRaw).getTime();
      if (!Number.isFinite(expiry)) continue;
      const daysLeft = Math.ceil((expiry - now) / 86_400_000);
      if (daysLeft > days || daysLeft < -7) continue;
      const expired = daysLeft <= 0;
      const row = {
        company_id: company.id,
        company_name: company.name,
        admin_email: company.email,
        plan: plan?.name || 'Starter',
        is_paid: isPaid,
        expires_at: new Date(expiry).toISOString(),
        days_left: daysLeft,
        status: expired ? 'expired' : 'expiring',
      };
      rows.push(row);

      if (shouldSend && company.email) {
        const title = expired
          ? 'Your VeFixx subscription has ended'
          : `Your VeFixx ${isPaid ? 'plan' : 'trial'} ends in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`;
        const html = emailShell(
          title,
          `<p style="font-size:14px;line-height:1.6;color:#334155">Hello ${escapeHtml(company.name)},</p>
          <p style="font-size:14px;line-height:1.6;color:#334155">${
            expired
              ? 'Your plan has expired. Renew from Billing to keep using attendance and payroll.'
              : `Your ${isPaid ? plan?.name || 'current' : 'free trial'} ends on <b>${new Date(expiry).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })}</b>. Renew from Billing to avoid any break in service.`
          }</p>
          ${tableHtml(
            ['Plan', 'Expires on', 'Status'],
            [[row.plan, new Date(expiry).toISOString().slice(0, 10), expired ? 'Expired' : `${daysLeft} day(s) left`]]
          )}`
        );
        const mail = await trySendMail({ to: company.email, subject: `VeFixx: ${title}`, html });
        emails.push({ company_id: company.id, to: company.email, delivered: mail.delivered, error: mail.error });
      }
    }

    return res.status(200).json({
      report: 'trial-expiry',
      window_days: days,
      generated_at: new Date().toISOString(),
      count: rows.length,
      companies: rows,
      emails,
    });
  } catch (err) {
    console.error('[automation/trial-expiry] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
