/**
 * Email verification for user and company accounts.
 * POST /api/auth/email/send   — send or resend a 6-digit code
 * POST /api/auth/email/verify — confirm the code (users get a session token)
 */
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db.js';
import { asyncHandler, signToken, type AuthUser } from '../middleware/auth.js';
import {
  VerificationError,
  issueVerificationCode,
  verifyEmailCode,
} from '../utils/emailVerification.js';
import { publicUser } from './auth.js';

export const emailVerificationRouter = Router();

const sendSchema = z.object({ email: z.string().email() });
const verifySchema = z.object({
  email: z.string().email(),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
});

type UserAccountRow = AuthUser & { password_hash: string; created_at?: string; email_verified: boolean };

async function findAccount(email: string): Promise<
  | { kind: 'user'; row: UserAccountRow }
  | { kind: 'company'; row: { id: number; name: string; email: string; is_active: boolean; email_verified: boolean } }
  | null
> {
  const userRes = await query<UserAccountRow>(
    'SELECT * FROM users WHERE email = $1',
    [email]
  );
  if (userRes.rows.length) return { kind: 'user', row: userRes.rows[0] };

  const companyRes = await query<{ id: number; name: string; email: string; is_active: boolean; email_verified: boolean }>(
    'SELECT id, name, email, is_active, email_verified FROM companies WHERE email = $1',
    [email]
  );
  if (companyRes.rows.length) return { kind: 'company', row: companyRes.rows[0] };

  return null;
}

// POST /api/auth/email/send
emailVerificationRouter.post(
  '/send',
  asyncHandler(async (req, res) => {
    const parsed = sendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Enter a valid email address.' });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const account = await findAccount(email);
    if (!account) {
      res.status(404).json({ error: 'ACCOUNT_NOT_FOUND', message: 'No account exists for this email.' });
      return;
    }
    if (account.row.email_verified) {
      res.status(400).json({ error: 'ALREADY_VERIFIED', message: 'This email is already verified. You can sign in.' });
      return;
    }

    const name = account.kind === 'user' ? account.row.full_name : account.row.name;
    const result = await issueVerificationCode(email, name);
    if (!result.sent) {
      res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: `Please wait ${result.retryAfter} seconds before requesting a new code.`,
        retry_after_seconds: result.retryAfter,
      });
      return;
    }
    res.json({
      ok: true,
      sent: true,
      delivered: result.delivered,
      expires_in_seconds: 600,
      message: 'We sent a 6-digit verification code to your email.',
    });
  })
);

// POST /api/auth/email/verify
emailVerificationRouter.post(
  '/verify',
  asyncHandler(async (req, res) => {
    const parsed = verifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Enter the 6-digit code from your email.' });
      return;
    }
    const email = parsed.data.email.trim().toLowerCase();
    const account = await findAccount(email);
    if (!account) {
      res.status(404).json({ error: 'ACCOUNT_NOT_FOUND', message: 'No account exists for this email.' });
      return;
    }
    if (account.row.email_verified) {
      res.status(400).json({ error: 'ALREADY_VERIFIED', message: 'This email is already verified. Please sign in.' });
      return;
    }

    try {
      await verifyEmailCode(email, parsed.data.code);
    } catch (error) {
      if (error instanceof VerificationError) {
        res.status(error.status).json({ error: error.code, message: error.message });
        return;
      }
      throw error;
    }

    if (account.kind === 'company') {
      await query('UPDATE companies SET email_verified = TRUE WHERE id = $1', [account.row.id]);
      res.json({ verified: true, type: 'company', email });
      return;
    }

    const updated = await query<AuthUser & { created_at?: string }>(
      'UPDATE users SET email_verified = TRUE WHERE id = $1 RETURNING *',
      [account.row.id]
    );
    const user = updated.rows[0];
    if (!user.is_active) {
      res.status(403).json({ error: 'ACCOUNT_DISABLED', message: 'This account has been deactivated' });
      return;
    }
    res.json({
      verified: true,
      type: 'user',
      token: signToken({
        id: user.id,
        role: user.role,
        email: user.email,
        full_name: user.full_name,
        company_id: (user as any).company_id ?? null,
      }),
      user: publicUser(user),
    });
  })
);
