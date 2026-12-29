// YouPI-PG (self-hosted UPI payment gateway) client helpers.
// Docs: https://github.com/youpi-pg/YouPI-PG/blob/main/docs/MERCHANT_INTEGRATION.md
//
// Environment variables:
//   YOUPI_API_URL         Base URL of the self-hosted gateway, e.g. https://pay.example.com
//   YOUPI_MERCHANT_ID     Merchant UUID from the YouPI merchant admin
//   YOUPI_WEBHOOK_SECRET  Webhook secret shown in the YouPI merchant admin
import crypto from 'node:crypto';

export function youpiConfig() {
  const apiUrl = (process.env.YOUPI_API_URL || '').trim().replace(/\/+$/, '');
  const merchantId = (process.env.YOUPI_MERCHANT_ID || '').trim();
  const webhookSecret = (process.env.YOUPI_WEBHOOK_SECRET || '').trim();
  return {
    apiUrl,
    merchantId,
    webhookSecret,
    configured: Boolean(apiUrl && merchantId && webhookSecret),
    hasApi: Boolean(apiUrl && merchantId),
  };
}

/** Creates a payment session on the gateway and returns { ok, paymentId, checkoutUrl } or { ok:false, message }. */
export async function createYoupiPayment({ orderId, amount, currency = 'INR', returnUrl }) {
  const { apiUrl, merchantId, hasApi } = youpiConfig();
  if (!hasApi) return { ok: false, notConfigured: true, message: 'YouPI-PG is not configured.' };

  try {
    const response = await fetch(`${apiUrl}/api/v1/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Merchant-Id': merchantId,
      },
      body: JSON.stringify({
        orderId,
        amount: Number(amount).toFixed(2),
        currency,
        returnUrl,
      }),
      signal: AbortSignal.timeout(12_000),
    });
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!response.ok) {
      console.error('[youpi] create payment failed:', response.status, body?.error || body?.message || text.slice(0, 200));
      return {
        ok: false,
        message: body?.message || body?.error || `Payment gateway rejected the request (${response.status}).`,
      };
    }
    const checkoutUrl = body?.checkoutUrl || body?.checkout_url || null;
    const paymentId = body?.paymentId || body?.payment_id || null;
    if (!checkoutUrl) {
      return { ok: false, message: 'Payment gateway did not return a checkout link.' };
    }
    return { ok: true, paymentId, checkoutUrl };
  } catch (err) {
    console.error('[youpi] create payment error:', err?.message || err);
    return { ok: false, message: 'Could not reach the payment gateway. Try again in a moment.' };
  }
}

function safeEqualHex(a, b) {
  const bufA = Buffer.from(String(a).toLowerCase(), 'utf8');
  const bufB = Buffer.from(String(b).toLowerCase(), 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  try {
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Verifies the gateway webhook signature.
 * Supports X-Gateway-Signature = "sha256=" + HMAC-SHA256(secret, rawBody)
 * and X-Gateway-Signature-V2 = "sha256=" + HMAC-SHA256(secret, timestamp + "." + rawBody).
 */
export function verifyYoupiSignature({ headers = {}, rawBody, secret }) {
  if (!secret) return { ok: false, reason: 'NO_SECRET' };
  const raw = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody ?? ''), 'utf8');

  const v2 = String(headers['x-gateway-signature-v2'] || '').trim();
  const timestamp = String(headers['x-gateway-timestamp'] || '').trim();
  if (v2 && timestamp) {
    const expectedV2 = 'sha256=' + crypto.createHmac('sha256', secret).update(`${timestamp}.`).update(raw).digest('hex');
    if (v2.length === expectedV2.length && safeEqualHex(v2.slice(7), expectedV2.slice(7))) return { ok: true, version: 'v2' };
  }

  const sig = String(headers['x-gateway-signature'] || '').trim();
  if (!sig) return { ok: false, reason: 'MISSING_SIGNATURE' };
  const provided = sig.startsWith('sha256=') ? sig.slice(7) : sig;
  const expected = crypto.createHmac('sha256', secret).update(raw).digest('hex');
  if (!safeEqualHex(provided, expected)) return { ok: false, reason: 'INVALID_SIGNATURE' };
  return { ok: true, version: 'v1' };
}
