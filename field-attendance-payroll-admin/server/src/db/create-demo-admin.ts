import bcrypt from 'bcryptjs';
import { pool, query } from '../db.js';

// Find the demo company (Acme Tech)
const co = await query<{ id: number }>(
  `SELECT id FROM companies WHERE email = 'hr@acmetechsolutions.in' LIMIT 1`
);
const companyId = co.rows[0]?.id;
if (!companyId) { console.error('Demo company not found — run seed:platform first'); await pool.end(); process.exit(1); }

const hash = await bcrypt.hash('Admin@123', 10);
await query(
  `INSERT INTO users (email, password_hash, full_name, role, employee_code, monthly_base_salary, standard_shift_hours, company_id)
   VALUES ('admin@acmetech.in', $1, 'Acme Tech Admin', 'ADMIN', 'ADM-0001', 0, 8, $2)
   ON CONFLICT (email) DO UPDATE SET password_hash = $1, company_id = $2, is_active = TRUE`,
  [hash, companyId]
);

console.log('');
console.log('✅ Dashboard admin created:');
console.log('   Email:    admin@acmetech.in');
console.log('   Password: Admin@123');
console.log('   URL:      http://localhost:5173/login');
await pool.end();
