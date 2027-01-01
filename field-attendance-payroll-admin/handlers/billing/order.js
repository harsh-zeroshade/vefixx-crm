// POST /api/billing/order  — create a subscription payment order and YouPI-PG checkout link.
// GET  /api/billing/order?order_id=... — current status of one order (used for polling).
import crypto from 'node:crypto';
import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { youpiConfig, createYoupiPayment } from '../../lib/api/youpi.js';
import { round } from '../../lib/api/geo.js';
import { todayDateString } from '../../lib/api/salary.js';
import { enforceRateLimit } from '../../lib/api/rateLimit.js';

const schema = z.object({
  plan_id: z.coerce.number().int().positive(),
  months: z.coerce.number().int().min(1).max(12).optional().default(1),
});

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST' && req.method !== 'GET') return methodNotAllowed(res);
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;
    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    if (req.method === 'GET') {
      const orderId = String(req.query?.order_id || '').trim();
      if (!orderId) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'order_id is required' });
      const { data: order, error } = await supabase
        .from('payment_orders')
        .select('order_id, plan_id, amount, currency, months, employee_count, status, utr, method, paid_at, created_at, updated_at')
        .eq('company_id', cid)
        .eq('order_id', orderId)
        .maybeSingle();
      if (error) throw error;
      if (!order) return sendError(res, 404, 'NOT_FOUND', { message: 'Order not found.' });
      return res.status(200).json({ order });
    }

    if (!(await enforceRateLimit(req, res, `billing-order:${admin.id}`, { windowMs: 900_000, max: 12, durable: true, message: 'Too many payment attempts. Wait a few minutes and try again.' }))) return;

    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
    const { plan_id, months } = parsed.data;

    const { data: plan, error: planErr } = await supabase
      .from('subscription_plans')
      .select('id, slug, name, price_per_employee_per_month, max_employees, is_active')
      .eq('id', plan_id)
      .maybeSingle();
    if (planErr) throw planErr;
    if (!plan || plan.is_active === false) {
      return sendError(res, 404, 'PLAN_NOT_FOUND', { message: 'The selected plan is not available.' });
    }

    const price = Number(plan.price_per_employee_per_month) || 0;
    if (price <= 0) {
      return sendError(res, 400, 'PLAN_NOT_PAID', { message: 'The Starter plan is free. Choose Growth or Pro to pay.' });
    }

    const gateway = youpiConfig();
    if (!gateway.configured) {
      return sendError(res, 503, 'PAYMENT_GATEWAY_NOT_CONFIGURED', {
        message: 'UPI payment is not set up yet. Add YOUPI_API_URL, YOUPI_MERCHANT_ID and YOUPI_WEBHOOK_SECRET on the server.',
      });
    }

    const { count: employeeCount, error: empErr } = await supabase
      .from('users')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'EMPLOYEE')
      .eq('company_id', cid)
      .eq('is_active', true);
    if (empErr) throw empErr;
    const billableEmployees = Math.max(1, employeeCount ?? 0);

    const amount = round(price * billableEmployees * months, 2);
    const amountPaise = Math.round(amount * 100);
    const orderId = `VFX-${cid}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const appUrl = (process.env.APP_URL || 'https://vefixx.com').replace(/\/+$/, '');
    const returnUrl = `${appUrl}/billing?order=${encodeURIComponent(orderId)}`;

    const { data: order, error: insertErr } = await supabase
      .from('payment_orders')
      .insert({
        company_id: cid,
        plan_id: plan.id,
        order_id: orderId,
        amount,
        amount_paise: amountPaise,
        currency: 'INR',
        months,
        employee_count: billableEmployees,
        status: 'pending',
        created_by: admin.id,
      })
      .select('*')
      .single();
    if (insertErr) throw insertErr;

    const payment = await createYoupiPayment({ orderId, amount, currency: 'INR', returnUrl });
    if (!payment.ok) {
      await supabase.from('payment_orders').update({ status: 'failed', updated_at: new Date().toISOString() }).eq('id', order.id);
      return sendError(res, 502, 'PAYMENT_GATEWAY_ERROR', { message: payment.message || 'Could not start the payment.' });
    }

    const { data: updated, error: updErr } = await supabase
      .from('payment_orders')
      .update({ payment_id: payment.paymentId || null, checkout_url: payment.checkoutUrl, updated_at: new Date().toISOString() })
      .eq('id', order.id)
      .select('*')
      .single();
    if (updErr) throw updErr;

    return res.status(201).json({
      order: {
        order_id: updated.order_id,
        plan_id: updated.plan_id,
        amount: Number(updated.amount),
        amount_paise: Number(updated.amount_paise),
        currency: updated.currency,
        months: updated.months,
        employee_count: updated.employee_count,
        status: updated.status,
        created_at: updated.created_at,
      },
      checkout_url: payment.checkoutUrl,
      billing_month: todayDateString().slice(0, 7),
    });
  } catch (err) {
    console.error('[billing/order] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
