// Seeds a demo admin, geofence sites and field employees (idempotent — safe to run multiple times).
import bcrypt from 'bcryptjs';
import { pool, query } from '../db.js';

const adminHash = await bcrypt.hash('Admin@123', 10);
const employeeHash = await bcrypt.hash('Employee@123', 10);

// Admin account
await query(
  `INSERT INTO users (email, password_hash, full_name, role, employee_code, monthly_base_salary, standard_shift_hours)
   VALUES ('admin@vefixx.in', $1, 'Rajesh Kumar', 'ADMIN', 'ADM-0001', 0, 8) ON CONFLICT (email) DO NOTHING`,
  [adminHash]
);

// Geofence sites (Indian locations)
const sites = [
  ['Rajiv Gandhi Tech Park — Block C', 'Sector 24, Cyber City Road, Gurugram, HR 122002', 28.4947, 77.0894, 150],
  ['Infosys Campus — Gate 2', 'Electronics City Phase 1, Bengaluru, KA 560100', 12.8427, 77.6603, 180],
  ['Hiranandani Business Park', 'Powai, Mumbai, MH 400076', 19.1197, 72.9050, 120],
];
const siteIds: number[] = [];
for (const [name, address, lat, lng, radius] of sites) {
  const existing = await query<{ id: number }>('SELECT id FROM geofence_sites WHERE name = $1', [name]);
  if (existing.rows.length) {
    siteIds.push(existing.rows[0].id);
  } else {
    const inserted = await query<{ id: number }>(
      'INSERT INTO geofence_sites (name, address, latitude, longitude, allowed_radius_meters) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [name, address, lat, lng, radius]
    );
    siteIds.push(inserted.rows[0].id);
  }
}

// Field employees (Indian names, INR monthly salaries)
const employees = [
  ['Arjun Sharma',   'arjun.sharma@vefixx.in',   'EMP-1001', siteIds[0], 42000],
  ['Priya Nair',     'priya.nair@vefixx.in',      'EMP-1002', siteIds[0], 38000],
  ['Rohit Verma',    'rohit.verma@vefixx.in',     'EMP-1003', siteIds[1], 45000],
  ['Anjali Singh',   'anjali.singh@vefixx.in',    'EMP-1004', siteIds[1], 40000],
  ['Deepak Patel',   'deepak.patel@vefixx.in',    'EMP-1005', siteIds[2], 36000],
  ['Meera Iyer',     'meera.iyer@vefixx.in',      'EMP-1006', siteIds[2], 39000],
];
for (const [fullName, email, code, siteId, salary] of employees) {
  await query(
    `INSERT INTO users (email, password_hash, full_name, role, employee_code, site_id, monthly_base_salary, standard_shift_hours)
     VALUES ($1,$2,$3,'EMPLOYEE',$4,$5,$6,8) ON CONFLICT (email) DO NOTHING`,
    [email, employeeHash, fullName, code, siteId, salary]
  );
}

console.log('✅ Seed complete — VeFixx demo data loaded.');
console.log('');
console.log('Admin login:    admin@vefixx.in / Admin@123');
console.log('Employee login: arjun.sharma@vefixx.in / Employee@123');
console.log('');
console.log('Sites seeded:');
sites.forEach(([name]) => console.log(`  • ${name}`));
await pool.end();
