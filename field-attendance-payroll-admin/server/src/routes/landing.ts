/**
 * Landing page data endpoints.
 * Returns static, India-based demo content only. No customer data is read
 * from the database, so the public landing page never exposes real records.
 */
import { Router } from 'express';

export const landingRouter = Router();

const IST = '+05:30';
const istDate = (offsetDays = 0) =>
  new Date(Date.now() + 5.5 * 3_600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
const istIso = (offsetDays: number, h: number, m: number) =>
  `${istDate(offsetDays)}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00${IST}`;
const minutesAgo = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString();
const monthIST = () =>
  new Date().toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

const MODULES = [
  { id: 1, slug: 'attendance', name: 'Attendance', tagline: 'Selfie + GPS punch-in', description: 'Geofenced selfie clock-in with distance validation, a 40 m GPS accuracy ceiling and fake-GPS rejection.', badge: 'Real-time', accent: 'cyan', sort_order: 1, metric_label: 'GPS accuracy ceiling', metric_value: '40 m' },
  { id: 2, slug: 'tracking', name: 'Live Tracking', tagline: 'GPS every 30 seconds', description: 'See every on-duty field employee on the map — location, battery level, last-ping time and the full route for the day.', badge: 'Live', accent: 'iris', sort_order: 2, metric_label: 'Ping interval', metric_value: '30 s' },
  { id: 3, slug: 'payroll', name: 'Payroll', tagline: 'PF · ESI · PT auto-computed', description: 'Net hours × hourly rate at punch-out. PF 12%, ESI and Professional Tax are deducted automatically, in rupees.', badge: 'INR', accent: 'iris', sort_order: 3, metric_label: 'Deduction types', metric_value: '5' },
  { id: 4, slug: 'leave', name: 'Leave Management', tagline: 'CL · SL · EL with balances', description: 'Casual, Sick and Earned leave with yearly balances. Employees apply from the mobile app; admins approve in one tap.', badge: 'HR', accent: 'iris', sort_order: 4, metric_label: 'Leave types', metric_value: '3+' },
  { id: 5, slug: 'sites', name: 'Geofence Sites', tagline: 'Haversine boundary checks', description: 'Set a radius for each site (50–500 m) on a live map. Punch attempts outside the zone are rejected and logged.', badge: 'Map', accent: 'iris', sort_order: 5, metric_label: 'Min radius', metric_value: '50 m' },
  { id: 6, slug: 'employees', name: 'Employee Portal', tagline: 'Self-service from mobile', description: 'Field staff check shift history, daily earnings, payslips and leave — all from the VeFixx mobile app.', badge: 'Mobile', accent: 'iris', sort_order: 6, metric_label: 'App', metric_value: 'Android' },
  { id: 7, slug: 'alerts', name: 'Geofence Alerts', tagline: 'Mocked GPS · poor accuracy', description: 'Every rejected punch is logged with GPS coordinates, distance from site, reason code and IST timestamp for audit.', badge: 'Audit', accent: 'iris', sort_order: 7, metric_label: 'Rejection reasons', metric_value: '4' },
];

const STATS = [
  { id: 1, label: 'GPS accuracy ceiling', value: '40 m', delta: 'Fake GPS blocked', icon: 'locate', kind: 'impact', sort_order: 1 },
  { id: 2, label: 'Location ping interval', value: '30 s', delta: 'Live field visibility', icon: 'activity', kind: 'impact', sort_order: 2 },
  { id: 3, label: 'PF auto-deduction', value: '12%', delta: 'EPF compliant', icon: 'wallet', kind: 'impact', sort_order: 3 },
  { id: 4, label: 'Punches processed', value: '1,200+', delta: 'Across 28 states', icon: 'users', kind: 'impact', sort_order: 4 },
];

const PIPELINE = [
  { id: 1, step: 1, slug: 'check-in', title: 'Geofence check-in', kicker: 'Step 01 · Attendance', description: 'The field technician opens the app at the site. GPS and selfie are checked against the site fence before the shift starts.', sample_label: 'Distance from site pin', sample_value: '38 m', sample_meta: 'Inside 150 m geofence · GPS accuracy ±6 m' },
  { id: 2, step: 2, slug: 'attendance', title: 'Shift runs on the clock', kicker: 'Step 02 · Shift timer', description: 'The shift timer starts at punch-in. Location pings go to the office every 30 seconds and break hours stay editable.', sample_label: 'Net shift time', sample_value: '08:42 h', sample_meta: '30 min break deducted · IST' },
  { id: 3, step: 3, slug: 'work-log', title: 'Work log with photo proof', kicker: 'Step 03 · Field log', description: 'Technicians log tasks and attach site photos. Supervisors see completion on the same dashboard.', sample_label: 'Task completion', sample_value: '86%', sample_meta: '4 tasks done · 2 site photos attached' },
  { id: 4, step: 4, slug: 'project', title: 'Milestones and budget burn', kicker: 'Step 04 · Projects', description: 'Each site project tracks phases, due dates and spend in rupees, so overruns show up before month end.', sample_label: 'Budget used', sample_value: '63%', sample_meta: '₹4.1 L spent of ₹6.5 L budget' },
  { id: 5, step: 5, slug: 'payroll', title: 'Salary ready on payday', kicker: 'Step 05 · Payroll', description: 'At punch-out, net hours multiply by the hourly rate. PF, ESI and Professional Tax are calculated for the payslip.', sample_label: 'Net salary', sample_value: '₹44,940', sample_meta: 'PF 12% · ESI · PT deducted · paid to bank' },
];

const CUSTOMERS = [
  { id: 1, name: 'Bharat Infra Services', sector: 'Construction', quote: 'Supervisors used to call the office for every attendance correction. Now I see all 14 sites on one dashboard before my morning chai.', author: 'Rakesh Deshmukh', role: 'Head of Operations · Pune', metric: '₹8.4 L saved / year', sort_order: 1 },
  { id: 2, name: 'Suryodaya Utilities', sector: 'Power & Utilities', quote: 'Our line staff work across three districts. Geofenced selfie punch-ins made ghost attendance impossible.', author: 'Meenakshi Sundaram', role: 'HR Lead · Chennai', metric: '98.6% attendance', sort_order: 2 },
  { id: 3, name: 'Metro Facility Care', sector: 'Facility Management', quote: 'Payroll took four days every month. With PF, ESI and PT handled automatically, it now takes one afternoon.', author: 'Anjali Gupta', role: 'Finance Head · Gurugram', metric: '4 days → 4 hours', sort_order: 3 },
];

const ACTIVITY = [
  { id: 1, kind: 'punch', title: 'Suresh Yadav clocked in', detail: 'Geofence verified · selfie captured', site: 'Rajiv Gandhi Tech Park — Block C', amount: null, created_at: minutesAgo(2) },
  { id: 2, kind: 'punch', title: 'Priya Nair clocked in', detail: 'Inside geofence · 42 m from site pin', site: 'Infosys Campus — Gate 2', amount: null, created_at: minutesAgo(9) },
  { id: 3, kind: 'ping', title: 'Live ping · Arjun Sharma', detail: 'Location updated · battery 78%', site: 'Rajiv Gandhi Tech Park — Block C', amount: null, created_at: minutesAgo(14) },
  { id: 4, kind: 'punch', title: 'Meera Iyer clocked in', detail: 'Inside geofence · 55 m from site pin', site: 'Guindy Industrial Estate', amount: null, created_at: minutesAgo(22) },
  { id: 5, kind: 'payroll', title: 'Priya Nair payout released', detail: 'Salary credited to bank account', site: 'Infosys Campus — Gate 2', amount: 40660, created_at: minutesAgo(41) },
  { id: 6, kind: 'punch', title: 'Rohit Verma clocked in', detail: 'Inside geofence · 31 m from site pin', site: 'Hiranandani Business Park', amount: null, created_at: minutesAgo(58) },
];

const SITES = [
  { id: 1, name: 'Rajiv Gandhi Tech Park — Block C', code: 'S01', city: 'Gurugram', x: 28, y: 38, radius: 150, coverage: 90, checked_in: 18, required: 20, status: 'active', last_ping: minutesAgo(1) },
  { id: 2, name: 'Infosys Campus — Gate 2', code: 'S02', city: 'Bengaluru', x: 62, y: 24, radius: 180, coverage: 88, checked_in: 22, required: 25, status: 'active', last_ping: minutesAgo(2) },
  { id: 3, name: 'Hiranandani Business Park', code: 'S03', city: 'Mumbai', x: 40, y: 68, radius: 120, coverage: 78, checked_in: 14, required: 18, status: 'active', last_ping: minutesAgo(4) },
  { id: 4, name: 'Hinjewadi Phase 2 — Tower B', code: 'S04', city: 'Pune', x: 72, y: 58, radius: 150, coverage: 94, checked_in: 15, required: 16, status: 'active', last_ping: minutesAgo(1) },
  { id: 5, name: 'HITEC City — Cyber Towers', code: 'S05', city: 'Hyderabad', x: 20, y: 22, radius: 140, coverage: 65, checked_in: 11, required: 17, status: 'standby', last_ping: minutesAgo(6) },
  { id: 6, name: 'Guindy Industrial Estate', code: 'S06', city: 'Chennai', x: 55, y: 42, radius: 160, coverage: 100, checked_in: 19, required: 19, status: 'active', last_ping: minutesAgo(3) },
];

const PAYROLL = [
  { id: 1, period: monthIST(), employee_name: 'Arjun Sharma', role: 'Site Technician', site: 'Rajiv Gandhi Tech Park — Block C', base: 42000, overtime: 1200, overtime_hours: 3, allowance: 8400, deductions: 5460, net: 44940, status: 'queued', paid_at: null },
  { id: 2, period: monthIST(), employee_name: 'Priya Nair', role: 'Field Engineer', site: 'Infosys Campus — Gate 2', base: 38000, overtime: 1600, overtime_hours: 4, allowance: 7600, deductions: 4940, net: 40660, status: 'paid', paid_at: istIso(-2, 11, 30) },
  { id: 3, period: monthIST(), employee_name: 'Rohit Verma', role: 'Site Supervisor', site: 'Hiranandani Business Park', base: 45000, overtime: 1600, overtime_hours: 4, allowance: 9000, deductions: 5850, net: 48150, status: 'queued', paid_at: null },
  { id: 4, period: monthIST(), employee_name: 'Anjali Singh', role: 'Field Technician', site: 'Hinjewadi Phase 2 — Tower B', base: 40000, overtime: 1600, overtime_hours: 4, allowance: 8000, deductions: 5200, net: 42800, status: 'paid', paid_at: istIso(-2, 11, 45) },
  { id: 5, period: monthIST(), employee_name: 'Deepak Patel', role: 'Line Technician', site: 'HITEC City — Cyber Towers', base: 36000, overtime: 1200, overtime_hours: 3, allowance: 7200, deductions: 4680, net: 38520, status: 'queued', paid_at: null },
  { id: 6, period: monthIST(), employee_name: 'Meera Iyer', role: 'Safety Officer', site: 'Guindy Industrial Estate', base: 48000, overtime: 1600, overtime_hours: 4, allowance: 9600, deductions: 6240, net: 51360, status: 'paid', paid_at: istIso(-2, 12, 0) },
];

const EMPLOYEES = [
  { id: 1, full_name: 'Arjun Sharma', role: 'Site Technician', employee_code: 'EMP-1001', site: 'Rajiv Gandhi Tech Park — Block C', shift: 'Clocked in · 09:12 AM', status: 'On site', avatar_hue: 205, joined: '2024-04-08', phone: '+91 98110 45231', verified: true, initials: 'AS', emergency_contact: '+91 98110 77410', access_zones: 'Rajiv Gandhi Tech Park — Block C', certifications: 'Field Operations Certified' },
  { id: 2, full_name: 'Priya Nair', role: 'Field Engineer', employee_code: 'EMP-1002', site: 'Infosys Campus — Gate 2', shift: 'Clocked in · 09:05 AM', status: 'On site', avatar_hue: 285, joined: '2023-11-20', phone: '+91 98450 33127', verified: true, initials: 'PN', emergency_contact: '+91 98450 88210', access_zones: 'Infosys Campus — Gate 2', certifications: 'Electrical Safety Level 2' },
  { id: 3, full_name: 'Rohit Verma', role: 'Site Supervisor', employee_code: 'EMP-1003', site: 'Hiranandani Business Park', shift: 'Clocked in · 08:50 AM', status: 'On site', avatar_hue: 150, joined: '2022-07-11', phone: '+91 98200 77412', verified: true, initials: 'RV', emergency_contact: '+91 98200 11472', access_zones: 'Hiranandani Business Park', certifications: 'Supervisor Certified' },
  { id: 4, full_name: 'Anjali Singh', role: 'Field Technician', employee_code: 'EMP-1004', site: 'Hinjewadi Phase 2 — Tower B', shift: 'On route · ETA 12 min', status: 'On route', avatar_hue: 330, joined: '2025-01-15', phone: '+91 99230 45508', verified: true, initials: 'AS', emergency_contact: '+91 99230 67118', access_zones: 'Hinjewadi Phase 2 — Tower B', certifications: 'Fire Safety Level 1' },
  { id: 5, full_name: 'Deepak Patel', role: 'Line Technician', employee_code: 'EMP-1005', site: 'HITEC City — Cyber Towers', shift: 'Not on shift', status: 'Off site', avatar_hue: 40, joined: '2024-09-02', phone: '+91 90000 31864', verified: true, initials: 'DP', emergency_contact: '+91 90000 77823', access_zones: 'HITEC City — Cyber Towers', certifications: 'Field Operations Certified' },
  { id: 6, full_name: 'Meera Iyer', role: 'Safety Officer', employee_code: 'EMP-1006', site: 'Guindy Industrial Estate', shift: 'Clocked in · 09:00 AM', status: 'On site', avatar_hue: 95, joined: '2023-03-27', phone: '+91 98840 50217', verified: true, initials: 'MI', emergency_contact: '+91 98840 61190', access_zones: 'Guindy Industrial Estate', certifications: 'NEBOSH Safety Certified' },
];

const EVENTS = [
  { id: 1, title: 'Morning shift — Block C', kind: 'shift', site: 'Rajiv Gandhi Tech Park — Block C', start_time: istIso(0, 9, 0), end_time: istIso(0, 18, 0), attendees: 18, capacity: 20, owner: 'Rohit Verma', status: 'Live' },
  { id: 2, title: 'Evening shift — Gate 2', kind: 'shift', site: 'Infosys Campus — Gate 2', start_time: istIso(0, 14, 0), end_time: istIso(0, 22, 0), attendees: 14, capacity: 16, owner: 'Priya Nair', status: 'Upcoming' },
  { id: 3, title: 'Safety briefing — Guindy', kind: 'event', site: 'Guindy Industrial Estate', start_time: istIso(0, 11, 0), end_time: istIso(0, 12, 0), attendees: 19, capacity: 19, owner: 'Meera Iyer', status: 'Live' },
  { id: 4, title: 'PF & ESI document camp', kind: 'event', site: 'Corporate Office — Gurugram', start_time: istIso(2, 10, 0), end_time: istIso(2, 14, 0), attendees: 26, capacity: 40, owner: 'HR Team', status: 'Upcoming' },
];

const PROJECTS = [
  { id: 1, name: 'Block C — HVAC Retrofit', code: 'PRJ-101', site: 'Rajiv Gandhi Tech Park — Block C', progress: 64, status: 'Active', start_date: istDate(-24), due_date: istDate(18), budget: 650000, spent: 410000, lead: 'Rohit Verma', project_tasks: [{ id: 1, project_id: 1, name: 'Site survey', phase: 1, start_pct: 0, width_pct: 20, status: 'done' }, { id: 2, project_id: 1, name: 'Ducting installation', phase: 2, start_pct: 16, width_pct: 34, status: 'active' }, { id: 3, project_id: 1, name: 'Electrical panels', phase: 2, start_pct: 44, width_pct: 22, status: 'active' }, { id: 4, project_id: 1, name: 'Testing & handover', phase: 4, start_pct: 70, width_pct: 24, status: 'upcoming' }] },
  { id: 2, name: 'Gate 2 — Access Control', code: 'PRJ-102', site: 'Infosys Campus — Gate 2', progress: 38, status: 'Active', start_date: istDate(-12), due_date: istDate(30), budget: 480000, spent: 140000, lead: 'Priya Nair', project_tasks: [{ id: 5, project_id: 2, name: 'Cabling & conduits', phase: 1, start_pct: 0, width_pct: 26, status: 'done' }, { id: 6, project_id: 2, name: 'Reader installation', phase: 2, start_pct: 24, width_pct: 30, status: 'active' }, { id: 7, project_id: 2, name: 'Software integration', phase: 3, start_pct: 56, width_pct: 28, status: 'upcoming' }] },
  { id: 3, name: 'Tower B — Fire Safety Upgrade', code: 'PRJ-103', site: 'Hinjewadi Phase 2 — Tower B', progress: 82, status: 'Review', start_date: istDate(-40), due_date: istDate(6), budget: 320000, spent: 281000, lead: 'Anjali Singh', project_tasks: [{ id: 8, project_id: 3, name: 'Alarm panel replacement', phase: 1, start_pct: 0, width_pct: 30, status: 'done' }, { id: 9, project_id: 3, name: 'Sprinkler line checks', phase: 2, start_pct: 28, width_pct: 36, status: 'done' }, { id: 10, project_id: 3, name: 'Mock drill & sign-off', phase: 3, start_pct: 66, width_pct: 28, status: 'active' }] },
];

const WORKLOGS = [
  { id: 1, project: 'PRJ-101 · Block C — HVAC Retrofit', task: 'Ducting installed on 3rd floor east wing', employee: 'Arjun Sharma', site: 'Rajiv Gandhi Tech Park — Block C', hours: 6, progress: 64, status: 'Approved', logged_date: istDate(0) },
  { id: 2, project: 'PRJ-102 · Gate 2 — Access Control', task: 'Card readers mounted at Gate 2 entry', employee: 'Priya Nair', site: 'Infosys Campus — Gate 2', hours: 5, progress: 38, status: 'Approved', logged_date: istDate(0) },
  { id: 3, project: 'PRJ-103 · Tower B — Fire Safety Upgrade', task: 'Sprinkler pressure test — floors 5 to 8', employee: 'Anjali Singh', site: 'Hinjewadi Phase 2 — Tower B', hours: 7, progress: 82, status: 'Pending review', logged_date: istDate(-1) },
];

const SITE_CONTENT: Record<string, { id: number; slug: string; title: string; body: string }> = {
  privacy: { id: 1, slug: 'privacy', title: 'Privacy Policy', body: 'VeFixx stores attendance, selfie, location and payroll data only to run your company\'s field workforce records.\n\nLocation is captured only while an employee is on an active shift. Data stays on your company\'s own server or the VeFixx cloud and is never sold.\n\nFor data requests, contact your company administrator.' },
  terms: { id: 2, slug: 'terms', title: 'Terms of Service', body: 'VeFixx is provided to companies in India for field attendance, live tracking, payroll and leave management.\n\nYou are responsible for the accuracy of employee records, site geofences and salary settings. Misuse of the platform to track anyone without consent is not allowed.\n\nAll amounts are billed in Indian Rupees (INR), exclusive of GST.' },
  security: { id: 3, slug: 'security', title: 'Security', body: 'All sessions use JSON Web Tokens. Passwords are stored as bcrypt hashes.\n\nEvery punch is checked for fake GPS, poor GPS accuracy and geofence distance before it is recorded. Selfies are watermarked with the employee name, site, coordinates and IST timestamp.\n\nAdmin actions are role-restricted, and employees can only view their own records.' },
  support: { id: 4, slug: 'support', title: 'Support', body: 'Support is available Monday to Saturday, 9:00 AM to 7:00 PM IST.\n\nUse the demo request form on this page to reach the VeFixx team. We reply within one working day.' },
};

// GET /api/landing — static landing payload
landingRouter.get('/', (_req, res) => {
  res.json({ modules: MODULES, stats: STATS, pipeline: PIPELINE, customers: CUSTOMERS, activity: ACTIVITY });
});

// GET /api/landing/sites
landingRouter.get('/sites', (_req, res) => res.json(SITES));

// GET /api/landing/payroll
landingRouter.get('/payroll', (_req, res) => res.json(PAYROLL));

// GET /api/landing/worklogs
landingRouter.get('/worklogs', (_req, res) => res.json({ projects: PROJECTS, logs: WORKLOGS }));

// GET /api/landing/employees
landingRouter.get('/employees', (_req, res) => res.json(EMPLOYEES));

// GET /api/landing/events
landingRouter.get('/events', (_req, res) => res.json(EVENTS));

// GET /api/landing/activity
landingRouter.get('/activity', (_req, res) => res.json(ACTIVITY));

// GET /api/landing/content?slug=privacy
landingRouter.get('/content', (req, res) => {
  const slug = String(req.query.slug ?? '');
  const content = SITE_CONTENT[slug];
  if (!content) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  res.json(content);
});
