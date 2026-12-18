// Shared HTTP helpers for Vercel serverless API routes.
export function applyCors(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

export function sendError(res, status, error, extra = {}) {
  return res.status(status).json({ error, ...extra });
}

export function methodNotAllowed(res) {
  return sendError(res, 405, 'METHOD_NOT_ALLOWED', { message: 'Method not allowed' });
}

export function zodDetails(error) {
  return (error?.issues || []).map((i) => ({ field: (i.path || []).join('.'), message: i.message }));
}
