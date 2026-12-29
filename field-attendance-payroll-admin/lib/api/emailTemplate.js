// Branded transactional email templates for VeFixx security codes (OTP).
// Includes a visible unsubscribe link plus List-Unsubscribe headers so the
// mail follows bulk-sender and privacy rules (India DPDP Act 2023 / IT Rules).
import crypto from 'node:crypto';

const SITE_URL = (process.env.APP_URL || 'https://vefixx.com').replace(/\/+$/, '');
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || 'info@vefixx.com';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** HMAC token so an unsubscribe link cannot be forged for another address. */
export function signUnsubscribeToken(email) {
  const secret = process.env.JWT_SECRET || process.env.UNSUBSCRIBE_SECRET || '';
  return crypto
    .createHmac('sha256', secret)
    .update(`vefixx-unsubscribe:${String(email || '').trim().toLowerCase()}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyUnsubscribeToken(email, token) {
  const expected = signUnsubscribeToken(email);
  const given = String(token || '');
  if (!expected || given.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given));
  } catch {
    return false;
  }
}

export function unsubscribeUrl(email) {
  const e = encodeURIComponent(String(email || '').trim().toLowerCase());
  return `${SITE_URL}/api/unsubscribe?email=${e}&token=${signUnsubscribeToken(email)}`;
}

/**
 * Build a professional OTP email.
 * purpose: 'verification' (confirm email) or 'password_reset' (forgot password).
 */
export function renderOtpEmail({ name, code, purpose = 'verification', ttlMinutes = 10, email }) {
  const isReset = purpose === 'password_reset';
  const firstName = name ? String(name).trim().split(/\s+/)[0] : '';
  const greeting = firstName ? `Hello ${firstName},` : 'Hello,';
  const heading = isReset ? 'Reset your Vefixx password' : 'Verify your Vefixx email';
  const intro = isReset
    ? 'We received a request to reset the password for your Vefixx account. Enter this code in the Vefixx app to set a new password.'
    : 'Use this code to verify your email address and continue setting up your Vefixx account.';
  const actionLabel = isReset ? 'reset your password' : 'verify your email';
  const subject = isReset
    ? `Vefixx password reset code: ${code}`
    : `Vefixx verification code: ${code}`;
  const unsub = unsubscribeUrl(email || '');
  const year = new Date().getFullYear();

  const text = [
    greeting,
    '',
    heading,
    intro,
    '',
    `Code: ${code}`,
    `This code expires in ${ttlMinutes} minutes.`,
    '',
    `If you did not ask to ${actionLabel}, you can ignore this email. Do not share this code with anyone.`,
    '',
    'Need help? Write to ' + SUPPORT_EMAIL,
    '',
    `Unsubscribe from non-essential emails: ${unsub}`,
    `VeFixx · ${SITE_URL}`,
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#eef2f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef2f7;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dbe3ee;">
          <tr>
            <td style="background:#0b1b33;padding:22px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="font-size:22px;font-weight:800;letter-spacing:0.4px;color:#ffffff;">VeFixx</td>
                  <td align="right" style="font-size:11px;font-weight:600;letter-spacing:1.4px;text-transform:uppercase;color:#8fb3e6;">Field Workforce Platform</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 28px 8px;">
              <p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(greeting)}</p>
              <h1 style="margin:0 0 10px;font-size:21px;line-height:1.3;font-weight:700;color:#0f172a;">${escapeHtml(heading)}</h1>
              <p style="margin:0 0 22px;font-size:14px;line-height:1.65;color:#475569;">${escapeHtml(intro)}</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:0 28px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:420px;">
                <tr>
                  <td align="center" style="background:#f1f6ff;border:1px solid #c9dcfb;border-radius:14px;padding:20px 14px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#2563eb;margin-bottom:10px;">Your one-time code</div>
                    <div style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:34px;font-weight:800;letter-spacing:10px;color:#0b1b33;">${escapeHtml(code)}</div>
                    <div style="margin-top:10px;font-size:12px;color:#64748b;">Expires in ${ttlMinutes} minutes</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 28px 4px;">
              <p style="margin:0 0 10px;font-size:13px;line-height:1.65;color:#475569;">Enter this code in the <strong>Vefixx app</strong> to ${escapeHtml(actionLabel)}. Never share this code with anyone. VeFixx staff will never ask you for it.</p>
              <p style="margin:0;font-size:13px;line-height:1.65;color:#475569;">If you did not request this code, you can ignore this email. No changes were made to your account.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px 26px;">
              <div style="height:1px;background:#e2e8f0;margin-bottom:18px;"></div>
              <p style="margin:0 0 6px;font-size:12px;line-height:1.6;color:#64748b;">Need help? Contact us at <a href="mailto:${escapeHtml(SUPPORT_EMAIL)}" style="color:#2563eb;text-decoration:none;font-weight:600;">${escapeHtml(SUPPORT_EMAIL)}</a>.</p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 10px;">
                <tr>
                  <td style="border-radius:8px;background:#f8fafc;border:1px solid #dbe3ee;">
                    <a href="${escapeHtml(unsub)}" target="_blank" style="display:inline-block;padding:10px 18px;font-size:12px;font-weight:700;color:#334155;text-decoration:none;">Unsubscribe</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-size:11px;line-height:1.6;color:#94a3b8;">You received this email because a security code was requested for <strong style="color:#64748b;">${escapeHtml(email || 'your address')}</strong>. Unsubscribing stops non-essential emails. Account security codes are still sent when you request them.</p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;">
              <p style="margin:0;font-size:11px;line-height:1.6;color:#94a3b8;">© ${year} VeFixx. All rights reserved.<br />
              <a href="${escapeHtml(SITE_URL)}" style="color:#64748b;text-decoration:none;">${escapeHtml(SITE_URL.replace(/^https?:\/\//, ''))}</a> · This is an automated security email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return {
    subject,
    text,
    html,
    headers: {
      'List-Unsubscribe': `<${unsub}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  };
}
