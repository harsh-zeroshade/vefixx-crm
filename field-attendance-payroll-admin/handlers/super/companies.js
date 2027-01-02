// GET  /api/super/companies — all companies with plan + employee counts (search with ?q=).
// PUT  /api/super/companies — { id, action: 'plan' | 'toggle' | 'update', ... }
import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireSuperAdmin } from '../../lib/api/superAuth.js';

const putSchema = z.object({
  id: z.coerce.number().int().positive(),
  action: z.enum(['plan', 'toggle', 'update']),
  plan_slug: z.string().trim().min(1).max(40).optional(),
  months: z.coerce.number().int().min(1).max(60).optional(),
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().max(160).optional(),
  phone: z.string().trim().max(30).optional().nullable(),
  industry: z.string().trim().max(80).optional().nullable(),
  is_active: z.boolean().optional(),
  extend_trial_days: z.coerce.number().int().min(0).max(90).optional(),
});

async function loadCompanyRows() {
  const [companiesRes, plansRes, usersRes, ordersRes] = await Promise.all([
    supabase
      .from('companies')
      .select('id, name, email, slug, phone, industry, is_active, plan_id, plan_expires_at, trial_ends_at, email_verified, created_at')
      .order('created_at', { ascending: false })
      .limit(500),
    supabase.from('subscription_plans').select('id, slug, name, price_per_employee_per_month, max_employees, features, is_active'),
    supabase.from('users').select('company_id, role, is_active'),
    supabase.from('payment_orders').select('company_id, amount, status'),
  ]);
  for (const r of [companiesRes, plansRes, usersRes, ordersRes]) {
    if (r.error) throw r.error;
  }
  const planMap = new Map((plansRes.data || []).map((p) => [p.id, p]));
  const employeeCount = new Map();
  const adminCount = new Map();
  for (const u of usersRes.data || []) {
    if (u.company_id == null) continue;
    if (u.role === 'EMPLOYEE') employeeCount.set(u.company_id, (employeeCount.get(u.company_id) || 0) + 1);
    if (u.role === 'ADMIN') adminCount.set(u.company_id, (adminCount.get(u.company_id) || 0) + 1);
  }
  const revenueMap = new Map();
  for (const o of ordersRes.data || []) {
    if (o.status !== 'paid' || o.company_id == null) continue;
    revenueMap.set(o.company_id, (revenueMap.get(o.company_id) || 0) + (Number(o.amount) || 0));
  }
  return (companiesRes.data || []).map((c) => {
    const plan = c.plan_id ? planMap.get(c.plan_id) : null;
    return {
      id: c.id,
      name: c.name,
      email: c.email,
      slug: c.slug,
      phone: c.phone,
      industry: c.industry,
      is_active: c.is_active !== false,
      email_verified: c.email_verified !== false,
      plan_id: c.plan_id,
      plan_slug: plan?.slug || 'starter',
      plan_name: plan?.name || 'Starter',
      plan_expires_at: c.plan_expires_at,
      trial_ends_at: c.trial_ends_at,
      employee_count: employeeCount.get(c.id) || 0,
      admin_count: adminCount.get(c.id) || 0,
      paid_revenue: Number((revenueMap.get(c.id) || 0).toFixed(2)),
      created_at: c.created_at,
    };
  });
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    if (!requireSuperAdmin(req, res)) return;

    if (req.method === 'GET') {
      const q = String(req.query?.q || '').trim().toLowerCase();
      let companies = await loadCompanyRows();
      if (q) {
        companies = companies.filter((c) =>
          `${c.name} ${c.email} ${c.slug} ${c.phone || ''}`.toLowerCase().includes(q)
        );
      }
      return res.status(200).json({ companies, total: companies.length });
    }

    if (req.method === 'PUT') {
      const parsed = putSchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const id = input.id;

      const { data: company, error: compErr } = await supabase
        .from('companies')
        .select('id, email, is_active, plan_id, plan_expires_at, trial_ends_at')
        .eq('id', id)
        .maybeSingle();
      if (compErr) throw compErr;
      if (!company) return sendError(res, 404, 'COMPANY_NOT_FOUND', { message: 'Company not found.' });

      if (input.action === 'toggle') {
        const nextActive = company.is_active === false;
        const { error } = await supabase.from('companies').update({ is_active: nextActive }).eq('id', id);
        if (error) throw error;
        return res.status(200).json({ ok: true, id, is_active: nextActive });
      }

      if (input.action === 'plan') {
        if (!input.plan_slug) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Select a plan.' });
        const months = input.months ?? 12;
        const { data: plan, error: planErr } = await supabase
          .from('subscription_plans')
          .select('id, slug, name')
          .eq('slug', input.plan_slug)
          .maybeSingle();
        if (planErr) throw planErr;
        if (!plan) return sendError(res, 404, 'PLAN_NOT_FOUND', { message: 'That plan does not exist.' });
        const expiry = new Date();
        expiry.setMonth(expiry.getMonth() + months);
        const { error } = await supabase
          .from('companies')
          .update({ plan_id: plan.id, plan_expires_at: expiry.toISOString(), is_active: true })
          .eq('id', id);
        if (error) throw error;
        return res.status(200).json({ ok: true, id, plan_slug: plan.slug, plan_name: plan.name, expires_at: expiry.toISOString() });
      }

      // action === 'update'
      const updates = {};
      if (input.name !== undefined) updates.name = input.name;
      if (input.email !== undefined) updates.email = input.email.toLowerCase();
      if (input.phone !== undefined) updates.phone = input.phone || null;
      if (input.industry !== undefined) updates.industry = input.industry || null;
      if (input.is_active !== undefined) updates.is_active = input.is_active;
      if (input.extend_trial_days && input.extend_trial_days > 0) {
        const base = new Date();
        const trialEnd = base.getTime() + input.extend_trial_days * 86400000;
        updates.trial_ends_at = new Date(trialEnd).toISOString();
        if (!company.plan_expires_at || new Date(company.plan_expires_at).getTime() < trialEnd) {
          updates.plan_expires_at = new Date(trialEnd).toISOString();
        }
      }
      if (Object.keys(updates).length === 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'No fields to update.' });

      if (updates.email && updates.email !== company.email) {
        const { data: taken, error: takenErr } = await supabase.from('companies').select('id').eq('email', updates.email).maybeSingle();
        if (takenErr) throw takenErr;
        if (taken && taken.id !== id) return sendError(res, 409, 'EMAIL_EXISTS', { message: 'Another company already uses this email.' });
        // Keep the company admin login email in sync.
        await supabase.from('users').update({ email: updates.email }).eq('company_id', id).eq('role', 'ADMIN');
      }

      const { error } = await supabase.from('companies').update(updates).eq('id', id);
      if (error) throw error;
      const companies = await loadCompanyRows();
      return res.status(200).json({ ok: true, company: companies.find((c) => c.id === id) || null });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[super/companies] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
