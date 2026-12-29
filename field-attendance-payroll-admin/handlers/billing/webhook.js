// POST /api/billing/youpi-webhook — signed webhook from the YouPI-PG gateway.
//
// Fulfilment rule from the YouPI docs: a subscription is marked paid ONLY when
// event = RECONCILED, method = UPI and settlementState = RECONCILED, with a
// valid HMAC signature and a matching order id and amount. OBSERVED_SUCCESS is
// shown as "awaiting reconciliation" and does not extend the plan.
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { youpiConfig, verifyYoupiSignature } from '../../lib/api/youpi.js';
import { readRawBody, parseJsonBuffer } from '../../lib/api/rawBody.js';

const PAID_STATUSES = ['paid'];

function addMonths(date, months) {
  const d = new Date(date.getTime());
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
}

async function markOrderPaid(order, payload) {
  const now = new Date();
  const { data: claimed, error: claimErr } = await supabase
    .from('payment_orders')
    .update({
      status: 'paid',
      utr: payload.utr || order.utr || null,
      payment_id: payload.paymentId || order.payment_id || null,
      method: payload.method || order.method || null,
      settlement_state: payload.settlementState || 'RECONCILED',
      paid_at: now.toISOString(),
      updated_at: now.toISOString(),
    })
    .eq('order_id', order.order_id)
    .neq('status', 'paid')
    .select('*')
    .maybeSingle();
  if (claimErr) throw claimErr;
  if (!claimed) return { fulfilled: false, reason: 'ALREADY_PAID' };

  const { data: company, error: compErr } = await supabase
    .from('companies')
    .select('id, plan_id, plan_expires_at, trial_ends_at')
    .eq('id', order.company_id)
    .maybeSingle();
  if (compErr) throw compErr;
  if (!company) return { fulfilled: false, reason: 'COMPANY_NOT_FOUND' };

  const currentExpiry = company.plan_expires_at ? new Date(company.plan_expires_at) : null;
  const base = currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry : now;
  const newExpiry = addMonths(base, Number(order.months) || 1);

  const { error: updateErr } = await supabase
    .from('companies')
    .update({ plan_id: order.plan_id, plan_expires_at: newExpiry.toISOString(), is_active: true })
    .eq('id', company.id);
  if (updateErr) throw updateErr;

  const billingMonth = `${now.toISOString().slice(0, 7)}-01`;
  const { error: invoiceErr } = await supabase.from('billing_invoices').insert({
    company_id: company.id,
    plan_id: order.plan_id,
    amount: order.amount,
    employee_count: order.employee_count,
    billing_month: billingMonth,
    status: 'paid',
    paid_at: now.toISOString(),
  });
  if (invoiceErr) console.warn('[billing/webhook] invoice insert failed:', invoiceErr.message);

  return { fulfilled: true, plan_expires_at: newExpiry.toISOString() };
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    const config = youpiConfig();
    if (!config.webhookSecret) {
      return sendError(res, 503, 'WEBHOOK_NOT_CONFIGURED', { message: 'YOUPI_WEBHOOK_SECRET is not set.' });
    }

    const rawBody = await readRawBody(req);
    const signature = verifyYoupiSignature({
      headers: req.headers || {},
      rawBody,
      secret: config.webhookSecret,
    });
    if (!signature.ok) {
      console.warn('[billing/webhook] signature rejected:', signature.reason);
      return sendError(res, 401, 'INVALID_SIGNATURE', { message: 'Webhook signature is invalid.' });
    }

    const payload = parseJsonBuffer(rawBody);
    if (!payload || typeof payload !== 'object') {
      return sendError(res, 400, 'INVALID_PAYLOAD', { message: 'Webhook body must be JSON.' });
    }

    const event = String(payload.event || req.headers?.['x-gateway-event'] || '').toUpperCase();
    const deliveryId = String(
      payload.deliveryId || req.headers?.['x-gateway-delivery-id'] || `${payload.orderId || 'unknown'}:${event}:${payload.utr || ''}`
    );
    const orderId = String(payload.orderId || payload.order_id || '').trim();

    // Idempotency: a delivery id is stored once; retries return 200 without side effects.
    const { error: dupErr } = await supabase.from('payment_webhook_events').insert({
      delivery_id: deliveryId,
      order_id: orderId || null,
      event: event || null,
    });
    if (dupErr) {
      if (dupErr.code === '23505') return res.status(200).json({ received: true, duplicate: true });
      console.warn('[billing/webhook] event log failed:', dupErr.message);
    }

    if (!orderId) return res.status(200).json({ received: true, ignored: 'NO_ORDER_ID' });

    const { data: order, error: orderErr } = await supabase
      .from('payment_orders')
      .select('*')
      .eq('order_id', orderId)
      .maybeSingle();
    if (orderErr) throw orderErr;
    if (!order) return res.status(200).json({ received: true, ignored: 'ORDER_NOT_FOUND' });

    const method = String(payload.method || '').toUpperCase();
    const settlementState = String(payload.settlementState || '').toUpperCase();
    const paidAmountPaise = Number(payload.amountPaise ?? Math.round(Number(payload.amount || 0) * 100));
    const amountMatches = paidAmountPaise === Number(order.amount_paise);
    const deliveryIdValue = payload.paymentId || null;

    if (PAID_STATUSES.includes(order.status)) {
      return res.status(200).json({ received: true, status: order.status, already_paid: true });
    }

    if (event === 'RECONCILED' && method === 'UPI' && settlementState === 'RECONCILED') {
      if (!amountMatches) {
        await supabase
          .from('payment_orders')
          .update({
            status: 'manual_review',
            utr: payload.utr || null,
            settlement_state: settlementState,
            updated_at: new Date().toISOString(),
          })
          .eq('order_id', orderId);
        return res.status(200).json({ received: true, status: 'manual_review', reason: 'AMOUNT_MISMATCH' });
      }
      const result = await markOrderPaid(order, { ...payload, method, settlementState });
      return res.status(200).json({ received: true, status: result.fulfilled ? 'paid' : order.status, ...result });
    }

    if (event === 'OBSERVED_SUCCESS') {
      await supabase
        .from('payment_orders')
        .update({
          status: 'awaiting_reconciliation',
          utr: payload.utr || order.utr || null,
          payment_id: deliveryIdValue || order.payment_id || null,
          method: method || 'UPI',
          settlement_state: settlementState || 'NOT_RECONCILED',
          updated_at: new Date().toISOString(),
        })
        .eq('order_id', orderId)
        .neq('status', 'paid');
      return res.status(200).json({ received: true, status: 'awaiting_reconciliation' });
    }

    const statusMap = {
      MANUAL_REVIEW: 'manual_review',
      FAILED: 'failed',
      EXPIRED: 'expired',
      CANCELLED: 'cancelled',
    };
    const nextStatus = statusMap[event];
    if (nextStatus) {
      await supabase
        .from('payment_orders')
        .update({
          status: nextStatus,
          utr: payload.utr || order.utr || null,
          method: payload.method || order.method || null,
          settlement_state: payload.settlementState || null,
          updated_at: new Date().toISOString(),
        })
        .eq('order_id', orderId)
        .neq('status', 'paid');
      return res.status(200).json({ received: true, status: nextStatus });
    }

    // SUCCESS is COD / counter payment in YouPI-PG and never settles a UPI subscription.
    return res.status(200).json({ received: true, ignored: event || 'UNKNOWN_EVENT' });
  } catch (err) {
    console.error('[billing/webhook] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
