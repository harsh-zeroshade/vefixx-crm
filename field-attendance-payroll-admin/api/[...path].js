// Single Vercel Serverless Function that routes all /api/* requests.
// The Hobby plan allows at most 12 functions per deployment, so every handler
// lives in /handlers and is imported here with a static route table.
import adminAttendanceLogs from '../handlers/admin/attendance-logs.js';
import adminInsights from '../handlers/admin/insights.js';
import adminDailyTasks from '../handlers/admin/daily-tasks.js';
import adminDashboard from '../handlers/admin/dashboard.js';
import adminEmployees from '../handlers/admin/employees.js';
import adminGeofenceAlerts from '../handlers/admin/geofence-alerts.js';
import adminLiveLocations from '../handlers/admin/live-locations.js';
import adminPayroll from '../handlers/admin/payroll.js';
import adminProjects from '../handlers/admin/projects.js';
import adminSimulatePing from '../handlers/admin/simulate-ping.js';
import adminSites from '../handlers/admin/sites.js';
import adminReverseGeocode from '../handlers/admin/reverse-geocode.js';
import adminGeocode from '../handlers/admin/geocode.js';
import attendanceHistory from '../handlers/attendance/history.js';
import automationDailySummary from '../handlers/automation/daily-summary.js';
import automationMissingPunches from '../handlers/automation/missing-punches.js';
import automationPendingLeaves from '../handlers/automation/pending-leaves.js';
import automationTrialExpiry from '../handlers/automation/trial-expiry.js';
import billingOrder from '../handlers/billing/order.js';
import billingSummary from '../handlers/billing/summary.js';
import billingWebhook from '../handlers/billing/webhook.js';
import attendancePunchIn from '../handlers/attendance/punch-in.js';
import attendancePunchOut from '../handlers/attendance/punch-out.js';
import authChangePassword from '../handlers/auth/change-password.js';
import authEmailSend from '../handlers/auth/email/send.js';
import authEmailVerify from '../handlers/auth/email/verify.js';
import authLogin from '../handlers/auth/login.js';
import authMe from '../handlers/auth/me.js';
import authPasswordForgot from '../handlers/auth/password/forgot.js';
import authPasswordReset from '../handlers/auth/password/reset.js';
import authProfile from '../handlers/auth/profile.js';
import authParentSend from '../handlers/auth/parent/send.js';
import authParentVerify from '../handlers/auth/parent/verify.js';
import authRegisterEmployee from '../handlers/auth/register-employee.js';
import companyLogin from '../handlers/company/login.js';
import companyRegister from '../handlers/company/register.js';
import employeeDailyTasks from '../handlers/employee/daily-tasks.js';
import employeeFace from '../handlers/employee/face.js';
import employeeMySite from '../handlers/employee/my-site.js';
import holidaysList from '../handlers/holidays/list.js';
import enquiry from '../handlers/enquiry.js';
import health from '../handlers/health.js';
import leaveRequests from '../handlers/leave/requests.js';
import leaveReview from '../handlers/leave/review.js';
import leaveTypes from '../handlers/leave/types.js';
import leavesIndex from '../handlers/leaves/index.js';
import leavesBalance from '../handlers/leaves/balance.js';
import leavesCancel from '../handlers/leaves/cancel.js';
import locationsPing from '../handlers/locations/ping.js';
import unsubscribe from '../handlers/unsubscribe.js';

const routes = {
  'admin/attendance-logs': adminAttendanceLogs,
  'admin/insights': adminInsights,
  'admin/daily-tasks': adminDailyTasks,
  'admin/dashboard': adminDashboard,
  'admin/employees': adminEmployees,
  'admin/geofence-alerts': adminGeofenceAlerts,
  'admin/live-locations': adminLiveLocations,
  'admin/payroll': adminPayroll,
  'admin/projects': adminProjects,
  'admin/simulate-ping': adminSimulatePing,
  'admin/sites': adminSites,
  'admin/reverse-geocode': adminReverseGeocode,
  'admin/geocode': adminGeocode,
  'attendance/history': attendanceHistory,
  'automation/daily-summary': automationDailySummary,
  'automation/missing-punches': automationMissingPunches,
  'automation/pending-leaves': automationPendingLeaves,
  'automation/trial-expiry': automationTrialExpiry,
  'billing/order': billingOrder,
  'billing/summary': billingSummary,
  'billing/youpi-webhook': billingWebhook,
  'attendance/punch-in': attendancePunchIn,
  'attendance/punch-out': attendancePunchOut,
  'auth/change-password': authChangePassword,
  'auth/email/send': authEmailSend,
  'auth/email/verify': authEmailVerify,
  'auth/login': authLogin,
  'auth/me': authMe,
  'auth/password/forgot': authPasswordForgot,
  'auth/password/reset': authPasswordReset,
  'auth/profile': authProfile,
  'auth/parent/send': authParentSend,
  'auth/parent/verify': authParentVerify,
  'auth/register-employee': authRegisterEmployee,
  'company/login': companyLogin,
  'company/register': companyRegister,
  'employee/daily-tasks': employeeDailyTasks,
  'employee/face': employeeFace,
  'employee/my-site': employeeMySite,
  enquiry,
  holidays: holidaysList,
  health,
  'leave/requests': leaveRequests,
  'leave/review': leaveReview,
  'leave/types': leaveTypes,
  leaves: leavesIndex,
  'leaves/balance': leavesBalance,
  'locations/ping': locationsPing,
  unsubscribe,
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

export default async function handler(req, res) {
  const key = routeKey(req).replace(/\/+$/, '');
  let fn = routes[key];
  if (!fn) {
    const cancelMatch = key.match(/^leaves\/(\d+)\/cancel$/);
    if (cancelMatch) {
      req.leaveId = cancelMatch[1];
      fn = leavesCancel;
    }
  }
  if (!fn) {
    return res.status(404).json({ error: 'NOT_FOUND', message: `API route not found: /api/${key}` });
  }
  return fn(req, res);
}
