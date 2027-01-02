// GET /api/super/plans — every subscription plan (active and inactive).
// PUT /api/super/plans — edit price, employee limit, features or active state.
import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireSuperAdmin } from '../../lib/api/superAuth.js';

const updateSchema = z.object({
  id: z.coerce.number().int().positive(),
  name: z.string().trim().min(2).max(60).optional(),
  price_per_employee_per_month: z.coerce.number().min(0).max(100000).optional(),
  max_employees: z.coerce.number().int().min(0).max(1000000).optional(),
  features: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  is_active: z.boolean().optional(),
});

function normalizePlan(p) {
  return {
    ...p,
    price_per_employee_per_month: Number(p.price_per_employee_per_month) || 0,
    max_employees: Number(p.max_employees) || 0,
    features: Array.isArray(p.features) ? p.features : [],
  };
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    if (!requireSuperAdmin(req, res)) return;

    if (req.method === 'GET') {
      const { data, error } = await supabase
        .from('subscription_plans')
        .select('id, slug, name, price_per_employee_per_month, max_employees, features, is_active, created_at')
        .order('price_per_employee_per_month', { ascending: true });
      if (error) throw error;
      return res.status(200).json({ plans: (data || []).map(normalizePlan) });
    }

    if (req.method === 'PUT') {
      const parsed = updateSchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const updates = {};
      for (const key of ['name', 'price_per_employee_per_month', 'max_employees', 'features', 'is_active']) {
        if (input[key] !== undefined) updates[key] = input[key];
      }
      if (Object.keys(updates).length === 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'No fields to update.' });
      const { data, error } = await supabase
        .from('subscription_plans')
        .update(updates)
        .eq('id', input.id)
        .select('id, slug, name, price_per_employee_per_month, max_employees, features, is_active, created_at')
        .maybeSingle();
      if (error) throw error;
      if (!data) return sendError(res, 404, 'PLAN_NOT_FOUND', { message: 'Plan not found.' });
      const { data: plans, error: listErr } = await supabase
        .from('subscription_plans')
        .select('id, slug, name, price_per_employee_per_month, max_employees, features, is_active, created_at')
        .order('price_per_employee_per_month', { ascending: true });
      if (listErr) throw listErr;
      return res.status(200).json({ ok: true, plan: normalizePlan(data), plans: (plans || []).map(normalizePlan) });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[super/plans] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
