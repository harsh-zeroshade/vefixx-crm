// Authentication + guard for platform owner (super admin) routes.
import { sendError } from './http.js';
import { verifyToken } from './auth.js';

export function extractSuperToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof header === 'string' && header.toLowerCase().startsWith('bearer ')) return header.slice(7).trim();
  return null;
}

/** Returns the JWT payload or sends 401/403 and returns null. */
export function requireSuperAdmin(req, res) {
  const token = extractSuperToken(req);
  if (!token) {
    sendError(res, 401, 'UNAUTHORIZED', { message: 'Super admin sign-in required.' });
    return null;
  }
  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    sendError(res, 401, 'INVALID_TOKEN', { message: 'Session expired. Sign in again.' });
    return null;
  }
  if (payload.role !== 'SUPER_ADMIN') {
    sendError(res, 403, 'FORBIDDEN', { message: 'Super admin access required.' });
    return null;
  }
  return payload;
}
