// GET /api/super/payments — recent payment orders and invoices across all companies.
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireSuperAdmin } from '../../lib/api/superAuth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    if (!requireSuperAdmin(req, res)) return;

    const status = String(req.query?.status || '').trim();
    let ordersQuery = supabase
      .from('payment_orders')
      .select('id, order_id, company_id, plan_id, amount, currency, months, employee_count, status, utr, method, paid_at, created_at')
      .order('created_at', { ascending: false })
      .limit(150);
    if (status) ordersQuery = ordersQuery.eq('status', status);

    const [ordersRes, invoicesRes, companiesRes, plansRes] = await Promise.all([
      ordersQuery,
      supabase
        .from('billing_invoices')
        .select('id, company_id, plan_id, amount, employee_count, billing_month, status, paid_at, created_at')
        .order('billing_month', { ascending: false })
        .limit(100),
      supabase.from('companies').select('id, name, email'),
      supabase.from('subscription_plans').select('id, slug, name'),
    ]);
    for (const r of [ordersRes, invoicesRes, companiesRes, plansRes]) {
      if (r.error) throw r.error;
    }
    const companyMap = new Map((companiesRes.data || []).map((c) => [c.id, c]));
    const planMap = new Map((plansRes.data || []).map((p) => [p.id, p]));
    const decorate = (row) => ({
      ...row,
      amount: Number(row.amount) || 0,
      company_name: companyMap.get(row.company_id)?.name || 'Unknown company',
      company_email: companyMap.get(row.company_id)?.email || null,
      plan_name: planMap.get(row.plan_id)?.name || '—',
      plan_slug: planMap.get(row.plan_id)?.slug || null,
    });

    return res.status(200).json({
      orders: (ordersRes.data || []).map(decorate),
      invoices: (invoicesRes.data || []).map(decorate),
    });
  } catch (err) {
    console.error('[super/payments] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
