// One-time database setup for a new database (for example Neon):
//   DATABASE_URL="postgresql://...-pooler.../neondb?sslmode=require" node scripts/db-setup.mjs [--admin=you@example.com]
// Applies every migration in ./drizzle, loads scripts/seed.sql (categories + exam patterns; safe to re-run),
// and optionally makes an existing account an admin. Reads DATABASE_URL from the environment or .env.
import 'dotenv/config';
import fs from 'fs';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

const url = process.env.DATABASE_URL;
if (!url) { console.error('Set DATABASE_URL first.'); process.exit(1); }
const admin = process.argv.find(a => a.startsWith('--admin='))?.slice(8);
const pool = new pg.Pool({ connectionString: url, max: 1 });
try {
  await migrate(drizzle(pool), { migrationsFolder: 'drizzle' });
  console.log('✓ migrations applied');
  await pool.query(fs.readFileSync('scripts/seed.sql', 'utf8'));
  console.log('✓ categories and exam patterns seeded');
  if (admin) {
    const r = await pool.query("UPDATE users SET role='admin' WHERE email=$1", [admin.toLowerCase()]);
    console.log(r.rowCount ? `✓ ${admin} is now an admin` : `! no account with email ${admin}: register on the site first, then re-run with --admin`);
  }
} catch (e) { console.error('✗ setup failed:', e.message); process.exitCode = 1; }
finally { await pool.end(); }
