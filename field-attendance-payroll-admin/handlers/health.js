import { applyCors, methodNotAllowed } from '../lib/api/http.js';

// GET /api/health — used by the mobile app to test the backend connection.
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  return res.status(200).json({ ok: true, success: true, service: 'vefixx-backend', time: new Date().toISOString() });
}
