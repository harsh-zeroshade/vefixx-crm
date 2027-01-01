// Parent / guardian OTP for accounts created by someone under 18 years old.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import supabase from '../../handlers/db-client.js';

export const PARENT_CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 45;
const MAX_ATTEMPTS = 5;
// Optional bypass code for local testing only. It is ignored in production.
const BYPASS_CODE = process.env.NODE_ENV === 'production' ? '' : process.env.OTP_BYPASS_CODE || '';
function matchesBypass(code) {
  if (!BYPASS_CODE) return false;
  const a = Buffer.from(String(code));
  const b = Buffer.from(BYPASS_CODE);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export class ParentVerificationError extends Error {
  constructor(status, code, message, retryAfter) {
    super(message);
    this.name = 'ParentVerificationError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

/** Keeps only digits and adds the India country code when a 10-digit number is given. */
export function normalizePhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function isValidPhone(raw) {
  const phone = normalizePhone(raw);
  return phone.length >= 10 && phone.length <= 15;
}

export function maskPhone(raw) {
  const phone = normalizePhone(raw);
  if (phone.length < 4) return phone;
  return `${'•'.repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}`;
}

async function sendSms(phone, code) {
  const apiKey = process.env.FAST2SMS_API_KEY || process.env.SMS_API_KEY;
  if (!apiKey) return { delivered: false };
  try {
    const message = `Your VeFixx parent consent code is ${code}. It expires in ${PARENT_CODE_TTL_MINUTES} minutes.`;
    const url = `https://www.fast2sms.com/dev/bulkV2?authorization=${encodeURIComponent(apiKey)}&route=q&message=${encodeURIComponent(message)}&numbers=${encodeURIComponent(phone)}&flash=0`;
    const response = await fetch(url);
    return { delivered: response.ok };
  } catch (err) {
    console.error('[parent-verification] sms failed:', err instanceof Error ? err.message : err);
    return { delivered: false };
  }
}

export async function issueParentCode(rawPhone, name) {
  const phone = normalizePhone(rawPhone);
  if (!phone) throw new ParentVerificationError(400, 'PARENT_PHONE_REQUIRED', 'Parent phone number is required.');

  const { data: existing, error: existingErr } = await supabase
    .from('phone_verifications')
    .select('last_sent_at')
    .eq('phone', phone)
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
  const expiresAt = new Date(now.getTime() + PARENT_CODE_TTL_MINUTES * 60000).toISOString();

  const { error: upsertErr } = await supabase.from('phone_verifications').upsert(
    {
      phone,
      code_hash: codeHash,
      expires_at: expiresAt,
      attempts: 0,
      last_sent_at: now.toISOString(),
    },
    { onConflict: 'phone' }
  );
  if (upsertErr) throw upsertErr;

  const { delivered } = await sendSms(phone, code);
  if (!delivered) {
    // Local development only. OTP codes are never written to logs in production.
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[parent-verification] local parent OTP for ${maskPhone(phone)}: ${code}`);
    }
  }
  return { sent: true, delivered, retryAfter: 0 };
}

export async function verifyParentCode(rawPhone, rawCode) {
  const phone = normalizePhone(rawPhone);
  const code = String(rawCode || '').trim();
  if (matchesBypass(code)) return;

  const { data: row, error } = await supabase
    .from('phone_verifications')
    .select('*')
    .eq('phone', phone)
    .maybeSingle();
  if (error) throw error;
  if (!row) {
    throw new ParentVerificationError(400, 'PARENT_CODE_NOT_FOUND', 'No parent verification code is active. Request a new code.');
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await supabase.from('phone_verifications').delete().eq('phone', phone);
    throw new ParentVerificationError(400, 'PARENT_CODE_EXPIRED', 'This code has expired. Request a new code.');
  }
  if ((row.attempts ?? 0) >= MAX_ATTEMPTS) {
    await supabase.from('phone_verifications').delete().eq('phone', phone);
    throw new ParentVerificationError(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong attempts. Request a new code.');
  }
  const ok = await bcrypt.compare(code, row.code_hash);
  if (!ok) {
    await supabase
      .from('phone_verifications')
      .update({ attempts: (row.attempts ?? 0) + 1 })
      .eq('phone', phone);
    throw new ParentVerificationError(400, 'INVALID_PARENT_CODE', 'The parent OTP is incorrect. Check the SMS and try again.');
  }
  await supabase.from('phone_verifications').delete().eq('phone', phone);
}
