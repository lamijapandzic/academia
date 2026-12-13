import "server-only";
import { Pool } from "pg";
import { serverConfig } from "./env";

let pool: Pool | null = null;

/** Service connection (bypasses RLS). Only server code may use it. */
export function getPool(): Pool {
  if (pool) return pool;
  const url = serverConfig().databaseUrl;
  if (!url) throw new Error("DATABASE_URL is not configured");
  pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10000 });
  return pool;
}

export type Queryable = Pick<Pool, "query">;
