import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Client, Pool } from "pg";

const ROOT = path.resolve(import.meta.dirname, "..");
export const ADMIN_URL = process.env.TEST_DATABASE_URL;

/** Creates a throwaway database with the Supabase shim and all migrations applied. */
export async function createTestDb(name: string): Promise<{ pool: Pool; drop: () => Promise<void> }> {
  const admin = new Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`drop database if exists ${name}`);
  await admin.query(`create database ${name}`);
  await admin.end();
  const url = new URL(ADMIN_URL!);
  url.pathname = `/${name}`;
  const pool = new Pool({ connectionString: url.toString(), max: 6 });
  await pool.query(readFileSync(path.join(ROOT, "supabase/tests/00_supabase_shim.sql"), "utf8"));
  for (const f of readdirSync(path.join(ROOT, "supabase/migrations")).sort()) {
    await pool.query(readFileSync(path.join(ROOT, "supabase/migrations", f), "utf8"));
  }
  return {
    pool,
    async drop() {
      await pool.end();
      const a = new Client({ connectionString: ADMIN_URL });
      await a.connect();
      await a.query(`drop database if exists ${name}`);
      await a.end();
    },
  };
}
