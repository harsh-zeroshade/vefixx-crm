// JWT authentication + role-based access control for API routes.
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import supabase from '../../handlers/db-client.js';
import { sendError } from './http.js';

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '12h';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  // Never fall back to a well-known default secret in production.
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET is not configured or is too short');
  }
  return secret;
}

export function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email, name: user.full_name },
    getJwtSecret(),
    { expiresIn: JWT_EXPIRES_IN, algorithm: 'HS256' }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
}

export async function hashPassword(plain) {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}

/**
 * Shared password policy (security baseline): at least 8 characters,
 * with at least one letter and one number. Returns an error message or null.
 */
export function passwordPolicyError(password, email) {
  const value = String(password || '');
  if (value.length < 8) return 'Password must be at least 8 characters';
  if (value.length > 128) return 'Password must be 128 characters or less';
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    return 'Password must include at least one letter and one number';
  }
  const lower = value.toLowerCase();
  if (email && lower === String(email).toLowerCase()) return 'Password cannot be the same as your email address';
  if (['password', 'password1', 'password123', '12345678', 'qwerty123'].includes(lower)) {
    return 'Choose a stronger password';
  }
  return null;
}

export function publicUser(u) {
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: u.role,
    phone: u.phone ?? null,
    designation: u.designation ?? null,
    company_id: u.company_id ?? null,
    must_change_password: u.must_change_password === true,
    employee_code: u.employee_code ?? null,
    bank_account: u.bank_account ?? null,
    bank_ifsc: u.bank_ifsc ?? null,
    bank_account_name: u.bank_account_name ?? null,
    site_id: u.site_id ?? null,
    monthly_base_salary: Number(u.monthly_base_salary) || 0,
    standard_shift_hours: Number(u.standard_shift_hours) || 8,
    is_active: u.is_active !== false,
    face_enrolled: Array.isArray(u.face_descriptor) && u.face_descriptor.length > 0,
    face_enrolled_at: u.face_enrolled_at ?? null,
    created_at: u.created_at,
  };
}

export function extractToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof header === 'string' && header.toLowerCase().startsWith('bearer ')) return header.slice(7).trim();
  return null;
}

// Columns the API needs. password_hash is deliberately left out of this query.
const USER_COLUMNS =
  'id, email, full_name, role, phone, designation, company_id, must_change_password, employee_code, ' +
  'bank_account, bank_ifsc, bank_account_name, site_id, monthly_base_salary, standard_shift_hours, ' +
  'is_active, face_descriptor, face_enrolled_at, face_photo_url, email_verified, age, parent_phone, ' +
  'parent_verified, created_at';

// Short-lived per-instance cache. The app polls every few seconds; this avoids a
// database round-trip for every authenticated request on the same warm function.
const USER_CACHE_TTL_MS = 15_000;
const userCache = new Map();

export function invalidateUserCache(id) {
  if (id === undefined || id === null) userCache.clear();
  else userCache.delete(Number(id));
}

/** Returns { user } or { error, status, message }. */
export async function getAuthUser(req) {
  const token = extractToken(req);
  if (!token) return { error: 'UNAUTHORIZED', status: 401, message: 'Missing Authorization: Bearer <token> header' };
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    return { error: 'INVALID_TOKEN', status: 401, message: 'Invalid or expired token' };
  }

  const cached = userCache.get(payload.sub);
  if (cached && cached.exp > Date.now()) {
    if (cached.user.is_active === false) return { error: 'ACCOUNT_DISABLED', status: 403, message: 'This account has been deactivated' };
    return { user: cached.user };
  }

  const { data: user, error } = await supabase
    .from('users')
    .select(USER_COLUMNS)
    .eq('id', payload.sub)
    .maybeSingle();
  if (error) return { error: 'AUTH_LOOKUP_FAILED', status: 500, message: error.message };
  if (!user) return { error: 'UNAUTHORIZED', status: 401, message: 'User no longer exists' };
  if (user.is_active === false) return { error: 'ACCOUNT_DISABLED', status: 403, message: 'This account has been deactivated' };
  if (userCache.size > 1000) userCache.clear();
  userCache.set(user.id, { user, exp: Date.now() + USER_CACHE_TTL_MS });
  return { user };
}

/**
 * Role-based middleware for serverless routes.
 * Returns the authenticated user, or sends the error response and returns null.
 */
export async function requireAuth(req, res, roles = null) {
  const result = await getAuthUser(req);
  if (result.error) {
    sendError(res, result.status, result.error, { message: result.message });
    return null;
  }
  if (roles && !roles.includes(result.user.role)) {
    sendError(res, 403, 'FORBIDDEN', { message: `This endpoint requires role: ${roles.join(' or ')}` });
    return null;
  }
  return result.user;
}
