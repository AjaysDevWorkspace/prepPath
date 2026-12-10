import { db } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

// Safe deployment diagnostics: reports which pieces are configured, never their values.
export async function GET() {
  const checks: Record<string, boolean | string> = {
    databaseUrlSet: Boolean(process.env.DATABASE_URL),
    pooledUrl: Boolean(process.env.DATABASE_URL?.includes("-pooler")),
    authSecretSet: Boolean(process.env.AUTH_SECRET),
    blobConfigured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
  };
  let database = "not checked";
  if (checks.databaseUrlSet) {
    try {
      await db.execute(sql`select 1`);
      const r = await db.execute(sql`select to_regclass('public.users') is not null as users, to_regclass('public.exam_patterns') is not null as patterns, to_regclass('public.passages') is not null as passages`);
      const row = r.rows[0] as { users: boolean; patterns: boolean; passages: boolean };
      database = row.users && row.patterns && row.passages ? "ready" : "connected, but tables are missing: run scripts/db-setup.mjs with this DATABASE_URL";
    } catch (e) {
      const code = (e as { code?: string; cause?: { code?: string } }).code || (e as { cause?: { code?: string } }).cause?.code || "unknown";
      database = `cannot connect (${code}): check DATABASE_URL`;
    }
  } else database = "DATABASE_URL is not set for this environment (Production / Preview / Development)";
  const ok = database === "ready" && checks.authSecretSet === true;
  return Response.json({ ok, database, ...checks }, { status: ok ? 200 : 500 });
}
