// Lightweight in-memory rate limiter for serverless API routes.
// Each warm function instance keeps its own counters. This stops scripted
// brute-force / abuse bursts without an extra database or paid service.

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
  res.setHeader('Retry-After', String(Math.max(1, retryAfter)));
  return res.status(429).json({
    error: 'RATE_LIMITED',
    message,
    retry_after_seconds: Math.max(1, retryAfter),
  });
}
