// GET /api/super/stats — platform-wide numbers for the super admin overview.
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireSuperAdmin } from '../../lib/api/superAuth.js';

function sumAmount(rows) {
  return Number((rows || []).reduce((s, r) => s + (Number(r.amount) || 0), 0).toFixed(2));
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    if (!requireSuperAdmin(req, res)) return;

    const nowIso = new Date().toISOString();
    const [companiesRes, employeesRes, adminsRes, sitesRes, activeRes, paidOrdersRes, pendingOrdersRes, invoicesRes] = await Promise.all([
      supabase.from('companies').select('id, is_active, plan_expires_at, trial_ends_at'),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'EMPLOYEE'),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'ADMIN'),
      supabase.from('geofence_sites').select('id', { count: 'exact', head: true }),
      supabase.from('companies').select('id', { count: 'exact', head: true }).eq('is_active', true).gt('plan_expires_at', nowIso),
      supabase.from('payment_orders').select('amount').eq('status', 'paid').limit(2000),
      supabase.from('payment_orders').select('id', { count: 'exact', head: true }).in('status', ['pending', 'awaiting_reconciliation', 'manual_review']),
      supabase.from('billing_invoices').select('amount, status').limit(2000),
    ]);
    for (const r of [companiesRes, employeesRes, adminsRes, sitesRes, activeRes, paidOrdersRes, pendingOrdersRes, invoicesRes]) {
      if (r.error) throw r.error;
    }

    const companies = companiesRes.data || [];
    const activeCompanies = companies.filter((c) => c.is_active !== false).length;
    const onTrial = companies.filter((c) => c.is_active !== false && c.trial_ends_at && new Date(c.trial_ends_at) > new Date() && (!c.plan_expires_at || new Date(c.plan_expires_at) <= new Date(nowIso))).length;
    const expired = companies.filter((c) => c.plan_expires_at && new Date(c.plan_expires_at) < new Date(nowIso)).length;
    const paidOrders = paidOrdersRes.data || [];
    const invoices = invoicesRes.data || [];

    return res.status(200).json({
      generated_at: nowIso,
      total_companies: companies.length,
      active_companies: activeCompanies,
      total_employees: employeesRes.count ?? 0,
      total_admins: adminsRes.count ?? 0,
      total_sites: sitesRes.count ?? 0,
      active_subscriptions: activeRes.count ?? 0,
      trial_companies: onTrial,
      expired_companies: expired,
      total_revenue: sumAmount(paidOrders),
      paid_orders: paidOrders.length,
      pending_orders: pendingOrdersRes.count ?? 0,
      invoice_revenue: sumAmount(invoices.filter((i) => i.status === 'paid')),
      pending_invoices: invoices.filter((i) => i.status === 'pending').length,
    });
  } catch (err) {
    console.error('[super/stats] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
