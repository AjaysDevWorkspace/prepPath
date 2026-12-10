import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// The connection is created on first use, not at import time: `next build` imports every route
// to collect its configuration, and the build must not need (or reach) the database.
const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
  __prepPathDb?: NodePgDatabase;
};

function connect(): NodePgDatabase {
  if (globalForDb.__prepPathDb) return globalForDb.__prepPathDb;
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required. On Vercel, add it under Settings → Environment Variables (use Neon's pooled URL).");
  }
  const pool =
    globalForDb.__arenaNextJsPostgresqlPool ??
    new Pool({
      connectionString: databaseUrl,
      // Serverless: keep few connections per instance and close idle ones; use Neon's pooled (-pooler) URL.
      max: process.env.VERCEL ? 3 : 10,
      idleTimeoutMillis: process.env.VERCEL ? 5000 : 30000,
    });
  globalForDb.__arenaNextJsPostgresqlPool = pool;
  globalForDb.__prepPathDb = drizzle(pool);
  return globalForDb.__prepPathDb;
}

export const db = new Proxy({} as NodePgDatabase, {
  get(_target, prop) {
    const real = connect() as unknown as Record<PropertyKey, unknown>;
    const value = real[prop];
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(real) : value;
  },
});
