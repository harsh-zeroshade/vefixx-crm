// Shared HTTP helpers for Vercel serverless API routes.

function resolveAllowedOrigin(req) {
  const origin = req.headers?.origin;
  if (typeof origin !== 'string' || !origin) return null;

  // Electron desktop shell / sandboxed contexts do not send an http origin.
  if (origin === 'null' || origin.startsWith('file://')) return origin;

  const host = req.headers?.['x-forwarded-host'] || req.headers?.host;
  if (host) {
    if (origin === `https://${host}` || origin === `http://${host}`) return origin;
  }

  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.includes(origin)) return origin;

  // Local development origins.
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return origin;

  return null;
}

export function applyCors(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = req.headers?.origin;
  if (typeof origin === 'string' && origin) {
    const allowed = resolveAllowedOrigin(req);
    if (!allowed) {
      res.status(403).json({ error: 'ORIGIN_NOT_ALLOWED', message: 'This origin is not allowed to call the API.' });
      return true;
    }
    res.setHeader('Access-Control-Allow-Origin', allowed);
    res.setHeader('Vary', 'Origin');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Client');
  res.setHeader('Access-Control-Max-Age', '600');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

export function sendError(res, status, error, extra = {}) {
  // Never send internal error text (database errors, stack details) to the client.
  if (status === 500) {
    const { details: _details, ...rest } = extra || {};
    return res.status(status).json({
      error,
      ...rest,
      message: 'Something went wrong on our side. Please try again in a moment.',
    });
  }
  return res.status(status).json({ error, ...extra });
}

export function methodNotAllowed(res) {
  return sendError(res, 405, 'METHOD_NOT_ALLOWED', { message: 'Method not allowed' });
}

export function zodDetails(error) {
  return (error?.issues || []).map((i) => ({ field: (i.path || []).join('.'), message: i.message }));
}
