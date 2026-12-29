// GET/POST /api/unsubscribe — email opt-out link (one-click List-Unsubscribe supported).
import supabase from './db-client.js';
import { verifyUnsubscribeToken } from '../lib/api/emailTemplate.js';

function page(title, message, ok) {
  const site = (process.env.APP_URL || 'https://vefixx.com').replace(/\/+$/, '');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${title} · VeFixx</title>
<style>
  body{margin:0;min-height:100dvh;display:grid;place-items:center;padding:24px;background:#eef2f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a}
  .card{width:100%;max-width:460px;background:#fff;border:1px solid #dbe3ee;border-radius:16px;padding:28px;text-align:center}
  h1{margin:0 0 10px;font-size:20px;color:${ok ? '#0f172a' : '#b91c1c'}}
  p{margin:0 0 18px;font-size:14px;line-height:1.65;color:#475569}
  a{display:inline-block;padding:11px 20px;border-radius:10px;background:#2563eb;color:#fff;font-size:13px;font-weight:700;text-decoration:none}
</style></head>
<body><div class="card"><h1>${title}</h1><p>${message}</p><a href="${site}">Go to VeFixx</a></div></body></html>`;
}

async function unsubscribe(email, token, res) {
  if (!verifyUnsubscribeToken(email, token)) {
    res.status(400).setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(page('Invalid link', 'This unsubscribe link is invalid or has expired. Please use the link in your latest email.', false));
  }
  const normalized = email.trim().toLowerCase();
  const { error } = await supabase
    .from('email_unsubscribes')
    .upsert({ email: normalized, created_at: new Date().toISOString() }, { onConflict: 'email' });
  if (error) {
    console.error('[unsubscribe] error:', error.message);
    res.status(500).setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(page('Something went wrong', 'We could not save your request right now. Please try again later.', false));
  }
  res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.end(
    page(
      'You are unsubscribed',
      'You will no longer receive non-essential emails from VeFixx. Account security codes (OTP) are still sent when you request them.',
      true
    )
  );
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' });
  }
  const email = String(req.query?.email || req.body?.email || '');
  const token = String(req.query?.token || req.body?.token || '');
  if (!email || !token) {
    res.status(400).setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(page('Invalid link', 'This unsubscribe link is missing information.', false));
  }
  return unsubscribe(email, token, res);
}
