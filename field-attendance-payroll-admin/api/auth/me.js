import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth, publicUser } from '../../lib/api/auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res);
    if (!user) return;
    return res.status(200).json({ user: publicUser(user) });
  } catch (err) {
    console.error('[auth/me] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
