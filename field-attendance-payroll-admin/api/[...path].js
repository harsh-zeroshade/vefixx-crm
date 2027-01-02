// Single Vercel Serverless Function that routes all /api/* requests.
// The Hobby plan allows at most 12 functions per deployment, so every handler
// lives in /handlers and is imported here with a static route table.
// Handlers are loaded on demand (dynamic import) so a cold start only parses
// the one module a request needs instead of all 55 handlers.

const routes = {
  'admin/attendance-logs': () => import('../handlers/admin/attendance-logs.js'),
  'admin/insights': () => import('../handlers/admin/insights.js'),
  'admin/daily-tasks': () => import('../handlers/admin/daily-tasks.js'),
  'admin/dashboard': () => import('../handlers/admin/dashboard.js'),
  'admin/employees': () => import('../handlers/admin/employees.js'),
  'admin/geofence-alerts': () => import('../handlers/admin/geofence-alerts.js'),
  'admin/live-locations': () => import('../handlers/admin/live-locations.js'),
  'admin/payroll': () => import('../handlers/admin/payroll.js'),
  'admin/projects': () => import('../handlers/admin/projects.js'),
  'admin/simulate-ping': () => import('../handlers/admin/simulate-ping.js'),
  'admin/sites': () => import('../handlers/admin/sites.js'),
  'admin/reverse-geocode': () => import('../handlers/admin/reverse-geocode.js'),
  'admin/geocode': () => import('../handlers/admin/geocode.js'),
  'attendance/history': () => import('../handlers/attendance/history.js'),
  'attendance/punch-in': () => import('../handlers/attendance/punch-in.js'),
  'attendance/punch-out': () => import('../handlers/attendance/punch-out.js'),
  'auth/change-password': () => import('../handlers/auth/change-password.js'),
  'auth/email/send': () => import('../handlers/auth/email/send.js'),
  'auth/email/verify': () => import('../handlers/auth/email/verify.js'),
  'auth/login': () => import('../handlers/auth/login.js'),
  'auth/me': () => import('../handlers/auth/me.js'),
  'auth/password/forgot': () => import('../handlers/auth/password/forgot.js'),
  'auth/password/reset': () => import('../handlers/auth/password/reset.js'),
  'auth/profile': () => import('../handlers/auth/profile.js'),
  'auth/parent/send': () => import('../handlers/auth/parent/send.js'),
  'auth/parent/verify': () => import('../handlers/auth/parent/verify.js'),
  'auth/register-employee': () => import('../handlers/auth/register-employee.js'),
  'automation/daily-summary': () => import('../handlers/automation/daily-summary.js'),
  'automation/missing-punches': () => import('../handlers/automation/missing-punches.js'),
  'automation/pending-leaves': () => import('../handlers/automation/pending-leaves.js'),
  'automation/trial-expiry': () => import('../handlers/automation/trial-expiry.js'),
  'billing/order': () => import('../handlers/billing/order.js'),
  'billing/summary': () => import('../handlers/billing/summary.js'),
  'billing/youpi-webhook': () => import('../handlers/billing/webhook.js'),
  'company/login': () => import('../handlers/company/login.js'),
  'company/register': () => import('../handlers/company/register.js'),
  'employee/daily-tasks': () => import('../handlers/employee/daily-tasks.js'),
  'employee/face': () => import('../handlers/employee/face.js'),
  'employee/my-site': () => import('../handlers/employee/my-site.js'),
  'holidays': () => import('../handlers/holidays/list.js'),
  'leave/requests': () => import('../handlers/leave/requests.js'),
  'leave/review': () => import('../handlers/leave/review.js'),
  'leave/types': () => import('../handlers/leave/types.js'),
  'leaves': () => import('../handlers/leaves/index.js'),
  'leaves/balance': () => import('../handlers/leaves/balance.js'),
  'locations/ping': () => import('../handlers/locations/ping.js'),
  'super/account': () => import('../handlers/super/account.js'),
  'super/companies': () => import('../handlers/super/companies.js'),
  'super/login': () => import('../handlers/super/login.js'),
  'super/payments': () => import('../handlers/super/payments.js'),
  'super/plans': () => import('../handlers/super/plans.js'),
  'super/stats': () => import('../handlers/super/stats.js'),
  'enquiry': () => import('../handlers/enquiry.js'),
  'health': () => import('../handlers/health.js'),
  'unsubscribe': () => import('../handlers/unsubscribe.js'),
};

function routeKey(req) {
  // Nested paths arrive through the /api/:path* rewrite in vercel.json, which keeps req.url.
  const pathname = (req.url || '').split('?')[0] || '';
  const fromUrl = pathname.replace(/^\/api\/?/, '');
  if (fromUrl) {
    try {
      return decodeURIComponent(fromUrl);
    } catch {
      return fromUrl;
    }
  }
  const raw = req.query?.path;
  if (Array.isArray(raw)) return raw.join('/');
  if (typeof raw === 'string') return raw;
  return '';
}

async function resolveHandler(key, req) {
  if (key === 'leaves' || key.startsWith('leaves/')) {
    const cancelMatch = key.match(/^leaves\/(\d+)\/cancel$/);
    if (cancelMatch) {
      req.leaveId = cancelMatch[1];
      const mod = await import('../handlers/leaves/cancel.js');
      return mod.default;
    }
  }
  const loader = routes[key];
  if (!loader) return null;
  const mod = await loader();
  return mod.default;
}

export default async function handler(req, res) {
  const key = routeKey(req).replace(/\/+$/, '');
  let fn = null;
  try {
    fn = await resolveHandler(key, req);
  } catch (err) {
    console.error('[api] handler load failed:', key, err);
    return res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Something went wrong on our side. Please try again in a moment.' });
  }
  if (!fn) {
    return res.status(404).json({ error: 'NOT_FOUND', message: `API route not found: /api/${key}` });
  }
  return fn(req, res);
}
