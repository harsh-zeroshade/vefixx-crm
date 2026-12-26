import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { sendMail } from './mailer.js';

export const CODE_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 45;
const MAX_ATTEMPTS = 5;

export class VerificationError extends Error {
  status: number;
  code: string;
  retryAfter?: number;

  constructor(status: number, code: string, message: string, retryAfter?: number) {
    super(message);
    this.name = 'VerificationError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Returns true when a code was sent, false when the resend cooldown is active. */
export async function issueVerificationCode(rawEmail: string, name?: string | null): Promise<{ sent: boolean; delivered: boolean; retryAfter: number }> {
  const email = normalizeEmail(rawEmail);

  const existing = await query<{ last_sent_at: string }>(
    'SELECT last_sent_at FROM email_verifications WHERE email = $1',
    [email]
  );
  if (existing.rows.length) {
    const elapsed = (Date.now() - new Date(existing.rows[0].last_sent_at).getTime()) / 1000;
    if (elapsed < RESEND_COOLDOWN_SECONDS) {
      return { sent: false, delivered: false, retryAfter: Math.ceil(RESEND_COOLDOWN_SECONDS - elapsed) };
    }
  }

  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  const codeHash = await bcrypt.hash(code, 8);

  await query(
    `INSERT INTO email_verifications (email, code_hash, expires_at, attempts, last_sent_at)
     VALUES ($1, $2, NOW() + INTERVAL '${CODE_TTL_MINUTES} minutes', 0, NOW())
     ON CONFLICT (email) DO UPDATE
       SET code_hash = EXCLUDED.code_hash,
           expires_at = EXCLUDED.expires_at,
           attempts = 0,
           last_sent_at = NOW()`,
    [email, codeHash]
  );

  const greeting = name ? `Hi ${String(name).split(' ')[0]},` : 'Hi,';
  let delivered = false;
  try {
    const result = await sendMail({
      to: email,
      subject: `Your VeFixx verification code: ${code}`,
      text: `${greeting}\n\nYour VeFixx email verification code is ${code}.\nIt expires in ${CODE_TTL_MINUTES} minutes.\n\nIf you did not request this, ignore this mail.`,
      html: `<p>${greeting}</p><p>Your VeFixx email verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:6px">${code}</p><p>It expires in ${CODE_TTL_MINUTES} minutes. If you did not request this, ignore this mail.</p>`,
    });
    delivered = result.delivered;
  } catch (error) {
    await query('DELETE FROM email_verifications WHERE email = $1', [email]);
    console.error('[email-verification] mail send failed:', error instanceof Error ? error.message : error);
    throw error;
  }

  if (!delivered) {
    // No mail service configured (or the send failed). Print the code so local development can continue.
    console.log(`[email-verification] code for ${email}: ${code} (valid ${CODE_TTL_MINUTES} minutes)`);
  }

  return { sent: true, delivered, retryAfter: 0 };
}

export async function verifyEmailCode(rawEmail: string, rawCode: string): Promise<void> {
  const email = normalizeEmail(rawEmail);
  const code = rawCode.trim();

  const result = await query<{ code_hash: string; expires_at: string; attempts: number }>(
    'SELECT code_hash, expires_at, attempts FROM email_verifications WHERE email = $1',
    [email]
  );
  const row = result.rows[0];
  if (!row) {
    throw new VerificationError(400, 'VERIFICATION_NOT_FOUND', 'No verification code is active for this email. Request a new code.');
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await query('DELETE FROM email_verifications WHERE email = $1', [email]);
    throw new VerificationError(400, 'VERIFICATION_EXPIRED', 'This code has expired. Request a new code.');
  }
  if (row.attempts >= MAX_ATTEMPTS) {
    await query('DELETE FROM email_verifications WHERE email = $1', [email]);
    throw new VerificationError(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong attempts. Request a new code.');
  }

  const ok = await bcrypt.compare(code, row.code_hash);
  if (!ok) {
    await query('UPDATE email_verifications SET attempts = attempts + 1 WHERE email = $1', [email]);
    throw new VerificationError(400, 'INVALID_VERIFICATION_CODE', 'The code is incorrect. Check the mail and try again.');
  }

  await query('DELETE FROM email_verifications WHERE email = $1', [email]);
}
