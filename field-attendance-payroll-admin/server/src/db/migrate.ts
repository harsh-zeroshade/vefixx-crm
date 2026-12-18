// Applies every SQL file in ./migrations in alphabetical order.
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../db.js';

const dir = path.resolve(process.cwd(), 'migrations');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();

for (const file of files) {
  const sql = fs.readFileSync(path.join(dir, file), 'utf8');
  console.log(`Applying migration ${file}...`);
  await pool.query(sql);
}
console.log(`Done — ${files.length} migration(s) applied.`);
await pool.end();
