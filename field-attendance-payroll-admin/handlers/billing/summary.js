// GET /api/billing/summary — current plan, plan catalog and payment history for the admin's company.
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { youpiConfig } from '../../lib/api/youpi.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;
    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    const [companyRes, plansRes, employeesRes, ordersRes] = await Promise.all([
      supabase
        .from('companies')
        .select('id, name, email, plan_id, plan_expires_at, trial_ends_at, created_at')
        .eq('id', cid)
        .maybeSingle(),
      supabase
        .from('subscription_plans')
        .select('id, slug, name, price_per_employee_per_month, max_employees, features')
        .eq('is_active', true)
        .order('price_per_employee_per_month', { ascending: true }),
      supabase.from('users').select('id', { count: 'exact', head: true }).eq('role', 'EMPLOYEE').eq('company_id', cid).eq('is_active', true),
      supabase
        .from('payment_orders')
        .select('id, order_id, plan_id, amount, currency, months, employee_count, status, utr, method, paid_at, created_at')
        .eq('company_id', cid)
        .order('created_at', { ascending: false })
        .limit(25),
    ]);
    if (companyRes.error) throw companyRes.error;
    if (plansRes.error) throw plansRes.error;
    if (employeesRes.error) throw employeesRes.error;
    if (ordersRes.error) throw ordersRes.error;

    const company = companyRes.data;
    const plans = (plansRes.data || []).map((p) => ({
      ...p,
      price_per_employee_per_month: Number(p.price_per_employee_per_month) || 0,
      max_employees: Number(p.max_employees) || 0,
      features: Array.isArray(p.features) ? p.features : [],
    }));
    const plan = plans.find((p) => p.id === company?.plan_id) || null;
    const gateway = youpiConfig();

    return res.status(200).json({
      company: company
        ? {
            id: company.id,
            name: company.name,
            email: company.email,
            plan_id: company.plan_id,
            plan_expires_at: company.plan_expires_at,
            trial_ends_at: company.trial_ends_at,
            created_at: company.created_at,
          }
        : null,
      plan,
      plans,
      employee_count: employeesRes.count ?? 0,
      orders: ordersRes.data || [],
      gateway_configured: gateway.configured,
    });
  } catch (err) {
    console.error('[billing/summary] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
