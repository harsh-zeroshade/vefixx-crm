// Forgot-password OTP (app login) — 6-digit code sent by email.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import supabase from '../../handlers/db-client.js';
import { sendMail, VerificationError } from './emailVerification.js';
import { renderOtpEmail } from './emailTemplate.js';

export const RESET_CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 45;
const MAX_ATTEMPTS = 5;
// Local testing only: the bypass code is ignored in production.
const BYPASS_CODE = process.env.NODE_ENV === 'production' ? '' : process.env.OTP_BYPASS_CODE || '';
function matchesBypass(code) {
  if (!BYPASS_CODE) return false;
  const a = Buffer.from(String(code));
  const b = Buffer.from(BYPASS_CODE);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export async function issuePasswordResetCode(rawEmail, name) {
  const email = normalizeEmail(rawEmail);

  const { data: existing, error: existingErr } = await supabase
    .from('password_reset_codes')
    .select('last_sent_at')
    .eq('email', email)
    .maybeSingle();
  if (existingErr) throw existingErr;
  if (existing?.last_sent_at) {
    const elapsed = (Date.now() - new Date(existing.last_sent_at).getTime()) / 1000;
    if (elapsed < RESEND_COOLDOWN_SECONDS) {
      return { sent: false, delivered: false, retryAfter: Math.ceil(RESEND_COOLDOWN_SECONDS - elapsed) };
    }
  }

  const code = crypto.randomInt(0, 1000000).toString().padStart(6, '0');
  const codeHash = await bcrypt.hash(code, 8);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + RESET_CODE_TTL_MINUTES * 60000).toISOString();

  const { error: upsertErr } = await supabase.from('password_reset_codes').upsert(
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
      purpose: 'password_reset',
      ttlMinutes: RESET_CODE_TTL_MINUTES,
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
    await supabase.from('password_reset_codes').delete().eq('email', email);
    console.error('[password-reset] mail send failed:', error instanceof Error ? error.message : error);
    throw error;
  }

  if (!delivered) {
    // Local development only. OTP codes are never written to logs in production.
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[password-reset] local code for ${email}: ${code}`);
    }
  }
  return { sent: true, delivered, retryAfter: 0 };
}

export async function verifyPasswordResetCode(rawEmail, rawCode) {
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode || '').trim();

  if (matchesBypass(code)) return;

  const { data: row, error } = await supabase
    .from('password_reset_codes')
    .select('*')
    .eq('email', email)
    .maybeSingle();
  if (error) throw error;
  if (!row) {
    throw new VerificationError(400, 'RESET_CODE_NOT_FOUND', 'No password reset code is active for this email. Request a new code.');
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await supabase.from('password_reset_codes').delete().eq('email', email);
    throw new VerificationError(400, 'RESET_CODE_EXPIRED', 'This reset code has expired. Request a new code.');
  }
  if ((row.attempts ?? 0) >= MAX_ATTEMPTS) {
    await supabase.from('password_reset_codes').delete().eq('email', email);
    throw new VerificationError(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong attempts. Request a new code.');
  }

  const ok = await bcrypt.compare(code, row.code_hash);
  if (!ok) {
    await supabase
      .from('password_reset_codes')
      .update({ attempts: (row.attempts ?? 0) + 1 })
      .eq('email', email);
    throw new VerificationError(400, 'INVALID_RESET_CODE', 'The reset code is incorrect. Check the mail and try again.');
  }

  await supabase.from('password_reset_codes').delete().eq('email', email);
}
