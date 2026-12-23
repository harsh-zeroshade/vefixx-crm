// Rate limiting for serverless API routes.
// - Local memory bucket = fast per-instance backstop.
// - Supabase bucket (RPC check_rate_limit) = shared counter across all
//   serverless instances, used for sensitive endpoints.
import supabase from '../../handlers/db-client.js';

const buckets = new Map();
const MAX_BUCKETS = 5000;

export function clientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || '';
  const ip = String(forwarded).split(',')[0].trim();
  return ip || 'unknown';
}

export function checkRateLimit(key, { windowMs = 60_000, max = 30 } = {}) {
  const now = Date.now();
  if (buckets.size > MAX_BUCKETS) {
    for (const [bucketKey, entry] of buckets) {
      if (entry.resetAt <= now) buckets.delete(bucketKey);
    }
  }
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfter: 0 };
  }
  if (entry.count >= max) {
    return { allowed: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true, retryAfter: 0 };
}

export function rateLimitResponse(res, retryAfter, message = 'Too many requests. Please wait and try again.') {
  const seconds = Math.max(1, Number(retryAfter) || 1);
  res.setHeader('Retry-After', String(seconds));
  return res.status(429).json({
    error: 'RATE_LIMITED',
    message,
    retry_after_seconds: seconds,
  });
}

/**
 * Returns true when the request may continue.
 * Returns false after sending a 429 response.
 */
export async function enforceRateLimit(req, res, key, options = {}) {
  const {
    windowMs = 60_000,
    max = 30,
    durable = false,
    message = 'Too many requests. Please wait and try again.',
  } = options;

  // Per-instance backstop (allow some headroom above the shared limit).
  const local = checkRateLimit(`local:${key}`, { windowMs, max: durable ? max * 2 : max });
  if (!local.allowed) {
    rateLimitResponse(res, local.retryAfter, message);
    return false;
  }

  if (!durable) return true;

  try {
    const { data, error } = await supabase.rpc('check_rate_limit', {
      p_key: key,
      p_window_seconds: Math.max(1, Math.ceil(windowMs / 1000)),
      p_max: max,
    });
    if (error) {
      console.warn('[rate-limit] shared check failed:', error.message);
      return true;
    }
    if (data && data.allowed === false) {
      rateLimitResponse(res, Number(data.retry_after) || Math.ceil(windowMs / 1000), message);
      return false;
    }
  } catch (err) {
    console.warn('[rate-limit] shared check error:', err?.message || err);
  }
  return true;
}
