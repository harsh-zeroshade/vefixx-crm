// Shared helpers for the n8n automation endpoints (secret-protected reports).
import crypto from 'node:crypto';
import { sendMail } from './emailVerification.js';
import { applyCors, sendError } from './http.js';

/** True when the request carries the correct X-Automation-Secret header. */
export function isAutomationAuthorized(req) {
  const secret = process.env.AUTOMATION_SECRET || '';
  if (!secret || secret.length < 16) return { ok: false, configured: false };
  const provided = String(req.headers?.['x-automation-secret'] || req.query?.secret || '').trim();
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return { ok: false, configured: true };
  return { ok: crypto.timingSafeEqual(a, b), configured: true };
}

/** Guard for automation handlers. Returns true when the request may continue. */
export function guardAutomation(req, res) {
  if (applyCors(req, res)) return false;
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendError(res, 405, 'METHOD_NOT_ALLOWED', { message: 'Method not allowed' });
    return false;
  }
  const auth = isAutomationAuthorized(req);
  if (!auth.configured) {
    sendError(res, 503, 'AUTOMATION_NOT_CONFIGURED', {
      message: 'Set AUTOMATION_SECRET (16+ characters) to enable automation endpoints.',
    });
    return false;
  }
  if (!auth.ok) {
    sendError(res, 401, 'UNAUTHORIZED', { message: 'Missing or wrong X-Automation-Secret header.' });
    return false;
  }
  return true;
}

/** Today's date (YYYY-MM-DD) in IST. */
export function istDateString(date = new Date()) {
  return new Date(date.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** Current time parts in IST. */
export function istNow(date = new Date()) {
  const shifted = new Date(date.getTime() + 5.5 * 3_600_000);
  return {
    date: shifted.toISOString().slice(0, 10),
    time: shifted.toISOString().slice(11, 16),
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
    day: shifted.getUTCDay(),
  };
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Simple branded HTML wrapper for automation emails. */
export function emailShell(title, bodyHtml) {
  const appUrl = (process.env.APP_URL || 'https://vefixx.com').replace(/\/+$/, '');
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6fa;font-family:Arial,Helvetica,sans-serif;color:#1b2433">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e3e8f0">
    <div style="background:#0A1424;padding:18px 24px;color:#ffffff;font-size:18px;font-weight:700">VeFixx <span style="color:#3B82F6">HRMS</span></div>
    <div style="padding:24px">
      <h2 style="margin:0 0 12px;font-size:18px;color:#0A1424">${escapeHtml(title)}</h2>
      ${bodyHtml}
      <p style="margin-top:24px;font-size:12px;color:#6b7a90">Open your dashboard: <a href="${appUrl}/hrms" style="color:#3B82F6">${appUrl}/hrms</a></p>
    </div>
    <div style="padding:14px 24px;background:#f4f6fa;font-size:11px;color:#6b7a90">Automated message from VeFixx HRMS. <a href="${appUrl}/api/unsubscribe" style="color:#6b7a90">Unsubscribe</a></div>
  </div></body></html>`;
}

export function tableHtml(headers, rows) {
  const th = headers.map((h) => `<th style="text-align:left;padding:8px 10px;border-bottom:2px solid #e3e8f0;font-size:12px;color:#546A85">${escapeHtml(h)}</th>`).join('');
  const tr = rows
    .map((r) => `<tr>${r.map((c) => `<td style="padding:8px 10px;border-bottom:1px solid #eef2f7;font-size:13px">${escapeHtml(c)}</td>`).join('')}</tr>`)
    .join('');
  return `<table style="width:100%;border-collapse:collapse;margin-top:8px"><thead><tr>${th}</tr></thead><tbody>${tr || `<tr><td style="padding:12px 10px;font-size:13px;color:#6b7a90">No rows</td></tr>`}</tbody></table>`;
}

/** Sends an email and returns { delivered, error }. Never throws. */
export async function trySendMail({ to, subject, html, text }) {
  try {
    if (!to) return { delivered: false, error: 'NO_RECIPIENT' };
    const result = await sendMail({ to, subject, html, text: text || subject });
    return { delivered: result.delivered !== false, error: null };
  } catch (err) {
    console.warn('[automation] mail failed:', err?.message || err);
    return { delivered: false, error: err?.message || 'MAIL_FAILED' };
  }
}
