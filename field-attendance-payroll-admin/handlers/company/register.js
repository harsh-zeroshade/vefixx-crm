import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { hashPassword, passwordPolicyError } from '../../lib/api/auth.js';
import { VerificationError, issueVerificationCode } from '../../lib/api/emailVerification.js';
import {
  ParentVerificationError,
  isValidPhone,
  issueParentCode,
  maskPhone,
  normalizePhone,
} from '../../lib/api/parentVerification.js';
import { clientIp, enforceRateLimit } from '../../lib/api/rateLimit.js';

const schema = z.object({
  company_name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8),
  phone: z.string().max(20).optional(),
  industry: z.string().max(60).optional(),
  employee_count_estimate: z.coerce.number().int().min(1).max(10000).optional(),
  age: z.coerce.number().int('Age must be a whole number').min(1, 'Age must be at least 1').max(120, 'Age must be 120 or less').optional(),
  parent_phone: z.string().max(20).optional().nullable(),
});

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 40);
}

// POST /api/company/register — new company signup (creates account + 14-day trial)
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);
  try {
    if (!(await enforceRateLimit(req, res, `company-register:${clientIp(req)}`, { windowMs: 3_600_000, max: 10, durable: true, message: 'Too many signup attempts. Try again later.' }))) return;
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
    }
    const { company_name, email, password, phone, industry, age } = parsed.data;
    const lowerEmail = email.trim().toLowerCase();
    const policyError = passwordPolicyError(password, lowerEmail);
    if (policyError) {
      return sendError(res, 400, 'WEAK_PASSWORD', {
        message: policyError,
        details: [{ field: 'password', message: policyError }],
      });
    }
    const needsParent = typeof age === 'number' && age < 18;
    if (needsParent && !isValidPhone(parsed.data.parent_phone)) {
      return sendError(res, 400, 'PARENT_PHONE_REQUIRED', {
        message: 'A parent or guardian phone number is required when the signup age is under 18.',
      });
    }
    const parentPhone = needsParent ? normalizePhone(parsed.data.parent_phone) : null;
    const parentVerified = !needsParent;

    const { data: existing, error: existingErr } = await supabase
      .from('companies')
      .select('id')
      .eq('email', lowerEmail)
      .maybeSingle();
    if (existingErr) throw existingErr;
    if (existing) {
      return sendError(res, 409, 'EMAIL_EXISTS', { message: 'A company account with this email already exists.' });
    }

    const { data: starterPlan } = await supabase
      .from('subscription_plans')
      .select('id')
      .eq('slug', 'starter')
      .maybeSingle();

    const passwordHash = await hashPassword(password);
    let slug = slugify(company_name);

    const { data: slugTaken } = await supabase.from('companies').select('id').eq('slug', slug).maybeSingle();
    if (slugTaken) slug = `${slug}-${Date.now().toString(36)}`;

    const now = Date.now();
    const trialEndsAt = new Date(now + 14 * 86400000).toISOString();

    const { data: company, error: insertErr } = await supabase
      .from('companies')
      .insert({
        name: company_name.trim(),
        slug,
        email: lowerEmail,
        password_hash: passwordHash,
        phone: phone || null,
        industry: industry || null,
        plan_id: starterPlan?.id ?? null,
        trial_ends_at: trialEndsAt,
        plan_expires_at: trialEndsAt,
        email_verified: false,
        age: typeof age === 'number' ? age : null,
        parent_phone: parentPhone,
        parent_verified: parentVerified,
      })
      .select('id, name, slug, email, phone, industry, plan_id, trial_ends_at, is_active, created_at')
      .single();
    if (insertErr) throw insertErr;

    // Web admin login reads the users table, so create the company ADMIN user too.
    const { error: adminErr } = await supabase.from('users').insert({
      email: lowerEmail,
      password_hash: passwordHash,
      full_name: company_name.trim(),
      role: 'ADMIN',
      company_id: company.id,
      email_verified: false,
      age: typeof age === 'number' ? age : null,
      parent_phone: parentPhone,
      parent_verified: parentVerified,
    });
    if (adminErr) console.error('[company/register] admin user:', adminErr.message);

    // Default leave types for the new company
    const leaveTypes = [
      { company_id: company.id, name: 'Casual Leave', code: 'CL', max_days_per_year: 12 },
      { company_id: company.id, name: 'Sick Leave', code: 'SL', max_days_per_year: 12 },
      { company_id: company.id, name: 'Earned Leave', code: 'EL', max_days_per_year: 15 },
    ];
    const { error: leaveErr } = await supabase.from('leave_types').upsert(leaveTypes, {
      onConflict: 'company_id,code',
      ignoreDuplicates: true,
    });
    if (leaveErr) console.error('[company/register] leave types:', leaveErr.message);

    let verificationSent = false;
    try {
      const issued = await issueVerificationCode(lowerEmail, company_name.trim());
      verificationSent = issued.sent;
    } catch (error) {
      // Remove the partially created account so the user can retry after fixing email setup.
      await supabase.from('users').delete().eq('company_id', company.id);
      await supabase.from('companies').delete().eq('id', company.id);
      throw error;
    }

    let parentVerificationSent = false;
    let parentPhoneMasked = null;
    if (needsParent && parentPhone) {
      parentPhoneMasked = maskPhone(parentPhone);
      try {
        const parentIssued = await issueParentCode(parentPhone, company_name.trim());
        parentVerificationSent = parentIssued.sent;
      } catch (error) {
        if (!(error instanceof ParentVerificationError)) throw error;
      }
    }

    return res.status(201).json({
      message: needsParent
        ? 'Company registered. Verify the parent/guardian OTP to continue.'
        : 'Company registered successfully. Check your email for the 6-digit verification code.',
      verification_required: true,
      verification_sent: verificationSent,
      parent_verification_required: needsParent,
      parent_verification_sent: parentVerificationSent,
      parent_phone: parentPhoneMasked,
      company: {
        id: company.id,
        name: company.name,
        slug: company.slug,
        email: company.email,
        trial_ends_at: company.trial_ends_at,
      },
    });
  } catch (err) {
    console.error('[company/register] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
