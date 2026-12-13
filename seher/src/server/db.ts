import "server-only";
import { Pool, type PoolConfig } from "pg";
import { serverConfig } from "./env";

let pool: Pool | null = null;

/**
 * Connection settings. With DATABASE_CA (the provider's root certificate, PEM)
 * TLS is verified against that certificate, host name included. Hosted
 * databases such as Supabase sign with their own CA, which is not in the
 * system store; without DATABASE_CA the connection string's sslmode applies.
 */
export function poolConfig(url: string, ca: string | null): PoolConfig {
  const base: PoolConfig = { max: 5, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000 };
  if (!ca) return { ...base, connectionString: url };
  const u = new URL(url);
  // pg lets ssl options in the URL override ours; drop them so the CA is used.
  for (const p of ["sslmode", "sslrootcert", "sslcert", "sslkey", "uselibpqcompat"]) u.searchParams.delete(p);
  return { ...base, connectionString: u.toString(), ssl: { ca: ca.replaceAll("\\n", "\n"), rejectUnauthorized: true } };
}

/** Service connection (bypasses RLS). Only server code may use it. */
export function getPool(): Pool {
  if (pool) return pool;
  const { databaseUrl, databaseCa } = serverConfig();
  if (!databaseUrl) throw new Error("DATABASE_URL is not configured");
  pool = new Pool(poolConfig(databaseUrl, databaseCa));
  return pool;
}

export type Queryable = Pick<Pool, "query">;
