/**
 * Seeds the VeFixx platform super-admin and a demo company.
 * Safe to run multiple times (idempotent).
 */
import bcrypt from 'bcryptjs';
import { pool, query } from '../db.js';

// ── Super Admin ────────────────────────────────────────────────────────────
const superAdminHash = await bcrypt.hash('SuperAdmin@123', 10);
await query(
  `INSERT INTO super_admins (email, password_hash, full_name)
   VALUES ('admin@vefixx.in', $1, 'VeFixx Super Admin')
   ON CONFLICT (email) DO NOTHING`,
  [superAdminHash]
);
console.log('✅ Super admin: admin@vefixx.in / SuperAdmin@123');

// ── Starter plan (FK) ──────────────────────────────────────────────────────
const starterRes = await query<{ id: number }>(
  `SELECT id FROM subscription_plans WHERE slug = 'starter'`
);
const starterId = starterRes.rows[0]?.id;

const growthRes = await query<{ id: number }>(
  `SELECT id FROM subscription_plans WHERE slug = 'growth'`
);
const growthId = growthRes.rows[0]?.id;

// ── Demo company ───────────────────────────────────────────────────────────
const companyHash = await bcrypt.hash('Company@123', 10);
let companyId: number;

const existingCompany = await query<{ id: number }>(
  `SELECT id FROM companies WHERE email = 'hr@acmetechsolutions.in'`
);

if (existingCompany.rows.length) {
  companyId = existingCompany.rows[0].id;
  console.log('ℹ️  Demo company already exists');
} else {
  const inserted = await query<{ id: number }>(
    `INSERT INTO companies (name, slug, email, password_hash, phone, industry, plan_id, plan_expires_at)
     VALUES ('Acme Tech Solutions Pvt Ltd', 'acmetech', 'hr@acmetechsolutions.in', $1,
             '+91 98100 12345', 'Information Technology', $2,
             NOW() + INTERVAL '1 year')
     RETURNING id`,
    [companyHash, growthId]
  );
  companyId = inserted.rows[0].id;
  console.log('✅ Demo company: hr@acmetechsolutions.in / Company@123');
}

// ── Geofence sites for demo company ───────────────────────────────────────
const demoSites = [
  ['Rajiv Gandhi Tech Park — Block C', 'Sector 24, Cyber City Road, Gurugram, HR 122002', 28.4947, 77.0894, 150],
  ['Infosys Campus — Gate 2',          'Electronics City Phase 1, Bengaluru, KA 560100',  12.8427, 77.6603, 180],
  ['Hiranandani Business Park',        'Powai, Mumbai, MH 400076',                        19.1197, 72.9050, 120],
];

const siteIds: number[] = [];
for (const [name, address, lat, lng, radius] of demoSites) {
  const existing = await query<{ id: number }>(
    `SELECT id FROM geofence_sites WHERE name = $1 AND company_id = $2`,
    [name, companyId]
  );
  if (existing.rows.length) {
    siteIds.push(existing.rows[0].id);
  } else {
    const ins = await query<{ id: number }>(
      `INSERT INTO geofence_sites (name, address, latitude, longitude, allowed_radius_meters, company_id)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [name, address, lat, lng, radius, companyId]
    );
    siteIds.push(ins.rows[0].id);
  }
}

// ── Department ─────────────────────────────────────────────────────────────
let deptId: number;
const existingDept = await query<{ id: number }>(
  `SELECT id FROM departments WHERE company_id = $1 AND name = 'Engineering'`,
  [companyId]
);
if (existingDept.rows.length) {
  deptId = existingDept.rows[0].id;
} else {
  const deptIns = await query<{ id: number }>(
    `INSERT INTO departments (company_id, name) VALUES ($1, 'Engineering') RETURNING id`,
    [companyId]
  );
  deptId = deptIns.rows[0].id;
}

// ── Employees for demo company ─────────────────────────────────────────────
const empHash = await bcrypt.hash('Employee@123', 10);
const employees = [
  ['Arjun Sharma',   'arjun.sharma@acmetech.in',   'EMP-1001', siteIds[0], 42000],
  ['Priya Nair',     'priya.nair@acmetech.in',      'EMP-1002', siteIds[0], 38000],
  ['Rohit Verma',    'rohit.verma@acmetech.in',     'EMP-1003', siteIds[1], 45000],
  ['Anjali Singh',   'anjali.singh@acmetech.in',    'EMP-1004', siteIds[1], 40000],
  ['Deepak Patel',   'deepak.patel@acmetech.in',    'EMP-1005', siteIds[2], 36000],
  ['Meera Iyer',     'meera.iyer@acmetech.in',      'EMP-1006', siteIds[2], 39000],
];

for (const [fullName, email, code, siteId, salary] of employees) {
  await query(
    `INSERT INTO users (email, password_hash, full_name, role, employee_code, site_id,
                        monthly_base_salary, standard_shift_hours, company_id, department_id)
     VALUES ($1,$2,$3,'EMPLOYEE',$4,$5,$6,8,$7,$8)
     ON CONFLICT (email) DO UPDATE SET company_id = $7, department_id = $8`,
    [email, empHash, fullName, code, siteId, salary, companyId, deptId]
  );
}

// ── Leave types for demo company ───────────────────────────────────────────
const leaveTypes = [
  ['Casual Leave', 'CL', 12], ['Sick Leave', 'SL', 12], ['Earned Leave', 'EL', 15],
];
for (const [name, code, days] of leaveTypes) {
  await query(
    `INSERT INTO leave_types (company_id, name, code, max_days_per_year)
     VALUES ($1,$2,$3,$4) ON CONFLICT (company_id, code) DO NOTHING`,
    [companyId, name, code, days]
  );
}

// ── Holidays ───────────────────────────────────────────────────────────────
const year = new Date().getFullYear();
const holidays = [
  ['Republic Day',       `${year}-01-26`], ['Holi',              `${year}-03-14`],
  ['Ram Navami',         `${year}-04-06`], ['Independence Day',  `${year}-08-15`],
  ['Gandhi Jayanti',     `${year}-10-02`], ['Diwali',            `${year}-10-20`],
  ['Christmas',          `${year}-12-25`],
];
for (const [name, date] of holidays) {
  await query(
    `INSERT INTO holidays (company_id, name, date) VALUES ($1,$2,$3)
     ON CONFLICT (company_id, date, name) DO NOTHING`,
    [companyId, name, date]
  );
}

console.log('');
console.log('═══════════════════════════════════════════════════');
console.log('  VeFixx Platform — Seed Complete');
console.log('═══════════════════════════════════════════════════');
console.log('');
console.log('  🔑 Super Admin (you):');
console.log('     admin@vefixx.in / SuperAdmin@123');
console.log('     → /super-admin dashboard');
console.log('');
console.log('  🏢 Demo Company (Acme Tech Solutions):');
console.log('     hr@acmetechsolutions.in / Company@123');
console.log('     → /login (company admin)');
console.log('');
console.log('  👷 Demo Employees (all use Employee@123):');
console.log('     arjun.sharma@acmetech.in');
console.log('     priya.nair@acmetech.in');
console.log('     rohit.verma@acmetech.in');
console.log('');

await pool.end();
