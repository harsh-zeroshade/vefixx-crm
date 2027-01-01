// Email verification helpers for the Vercel serverless API (Supabase).
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import supabase from '../../handlers/db-client.js';
import { renderOtpEmail } from './emailTemplate.js';

export const CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 45;
const MAX_ATTEMPTS = 5;

export class VerificationError extends Error {
  constructor(status, code, message, retryAfter) {
    super(message);
    this.name = 'VerificationError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export async function sendMail({ to, subject, text, html, headers }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { delivered: false };
  const from = process.env.EMAIL_FROM;
  if (!from) {
    throw new Error('EMAIL_FROM environment variable is required to send email. Set it to "VeFixx <noreply@your-verified-domain.com>".');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [to], subject, text, html, ...(headers ? { headers } : {}) }),
  });
  if (!response.ok) {
    let body = {};
    try {
      body = await response.json();
    } catch {
      body = { message: await response.text().catch(() => '') };
    }
    console.error('[email-verification] Resend rejected request:', body?.name, body?.message);
    const err = new Error(body?.message || `Mail service rejected the request (${response.status})`);
    if (body?.name) err.name = body.name;
    throw err;
  }
  return { delivered: true };
}

/** Returns { sent, delivered, retryAfter }. */
export async function issueVerificationCode(rawEmail, name) {
  const email = normalizeEmail(rawEmail);

  const { data: existing, error: existingErr } = await supabase
    .from('email_verifications')
    .select('last_sent_at')
    .eq('email', email)
    .maybeSingle();
  if (existingErr) throw existingErr;
  if (existing && existing.last_sent_at) {
    const elapsed = (Date.now() - new Date(existing.last_sent_at).getTime()) / 1000;
    if (elapsed < RESEND_COOLDOWN_SECONDS) {
      return { sent: false, delivered: false, retryAfter: Math.ceil(RESEND_COOLDOWN_SECONDS - elapsed) };
    }
  }

  const code = crypto.randomInt(0, 1000000).toString().padStart(6, '0');
  const codeHash = await bcrypt.hash(code, 8);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CODE_TTL_MINUTES * 60000).toISOString();

  const { error: upsertErr } = await supabase.from('email_verifications').upsert(
    {
      email,
      code_hash: codeHash,
      expires_at: expiresAt,
      attempts: 0,
      last_sent_at: now.toISOString(),
    },
    { onConflict: 'email' }
  );
  if (upsertErr) throw upsertErr;

  let delivered = false;
  try {
    const mail = renderOtpEmail({
      name,
      code,
      purpose: 'verification',
      ttlMinutes: CODE_TTL_MINUTES,
      email,
    });
    const result = await sendMail({
      to: email,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      headers: mail.headers,
    });
    delivered = result.delivered;
  } catch (error) {
    await supabase.from('email_verifications').delete().eq('email', email);
    console.error('[email-verification] mail send failed:', error instanceof Error ? error.message : error);
    throw error;
  }

  if (!delivered) {
    // Local development only: print the code so it can be read in the terminal.
    // OTP codes are never written to logs in production.
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[email-verification] local code for ${email}: ${code}`);
    }
  }

  return { sent: true, delivered, retryAfter: 0 };
}

// Optional bypass code for local testing only. It is ignored in production.
const BYPASS_CODE = process.env.NODE_ENV === 'production' ? '' : process.env.OTP_BYPASS_CODE || '';
function matchesBypass(code) {
  if (!BYPASS_CODE) return false;
  const a = Buffer.from(String(code));
  const b = Buffer.from(BYPASS_CODE);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function verifyEmailCode(rawEmail, rawCode) {
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode || '').trim();

  if (matchesBypass(code)) return;

  const { data: row, error } = await supabase
    .from('email_verifications')
    .select('*')
    .eq('email', email)
    .maybeSingle();
  if (error) throw error;
  if (!row) {
    throw new VerificationError(400, 'VERIFICATION_NOT_FOUND', 'No verification code is active for this email. Request a new code.');
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await supabase.from('email_verifications').delete().eq('email', email);
    throw new VerificationError(400, 'VERIFICATION_EXPIRED', 'This code has expired. Request a new code.');
  }
  if ((row.attempts ?? 0) >= MAX_ATTEMPTS) {
    await supabase.from('email_verifications').delete().eq('email', email);
    throw new VerificationError(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong attempts. Request a new code.');
  }

  const ok = await bcrypt.compare(code, row.code_hash);
  if (!ok) {
    await supabase
      .from('email_verifications')
      .update({ attempts: (row.attempts ?? 0) + 1 })
      .eq('email', email);
    throw new VerificationError(400, 'INVALID_VERIFICATION_CODE', 'The code is incorrect. Check the mail and try again.');
  }

  await supabase.from('email_verifications').delete().eq('email', email);
}

/** Finds the pending account behind an email. Returns { kind, row } or null. */
export async function findAccount(email) {
  const normalized = normalizeEmail(email);
  const { data: user, error: userErr } = await supabase
    .from('users')
    .select('*')
    .eq('email', normalized)
    .maybeSingle();
  if (userErr) throw userErr;
  if (user) return { kind: 'user', row: user };

  const { data: company, error: companyErr } = await supabase
    .from('companies')
    .select('*')
    .eq('email', normalized)
    .maybeSingle();
  if (companyErr) throw companyErr;
  if (company) return { kind: 'company', row: company };

  return null;
}
