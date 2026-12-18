/**
 * Minimal production seed — creates only the VeFixx platform super-admin
 * and the three subscription plan tiers. All demo companies and employees
 * are intentionally omitted.
 */
import bcrypt from 'bcryptjs';
import { pool, query } from '../db.js';

// ── Subscription plans ───────────────────────────────────────────────────
await query(`
  INSERT INTO subscription_plans (slug, name, price_per_employee_per_month, max_employees, features)
  VALUES
    ('starter', 'Starter',  0,  25,  '["attendance","basic_reports","mobile_app"]'),
    ('growth',  'Growth',   15, 200, '["attendance","payroll","gps_tracking","leave_management","advanced_reports","mobile_app"]'),
    ('pro',     'Pro',      30, 9999,'["attendance","payroll","gps_tracking","leave_management","advanced_reports","mobile_app","custom_branding","priority_support","api_access"]')
  ON CONFLICT (slug) DO NOTHING
`);
console.log('✅ Subscription plans seeded');

// ── Super admin ──────────────────────────────────────────────────────────
const hash = await bcrypt.hash('Admin@123', 10);
await query(
  `INSERT INTO super_admins (email, password_hash, full_name)
   VALUES ('admin@vefixx.in', $1, 'VeFixx Admin')
   ON CONFLICT (email) DO NOTHING`,
  [hash]
);
console.log('✅ Super admin: admin@vefixx.in / Admin@123');

console.log('');
console.log('Platform is clean and ready. Companies register at /register.');
await pool.end();
