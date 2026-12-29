// Dedicated entry for the YouPI-PG webhook so the raw request bytes are available
// for the HMAC-SHA256 signature check. vercel.json rewrites
// /api/billing/youpi-webhook to this function.
import billingWebhook from '../handlers/billing/webhook.js';

export const config = {
  api: {
    bodyParser: false,
  },
};

export default function handler(req, res) {
  return billingWebhook(req, res);
}
