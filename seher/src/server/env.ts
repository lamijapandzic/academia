import "server-only";

export interface ServerConfig {
  databaseUrl: string | null;
  /** Root certificate (PEM) of the database's TLS, e.g. Supabase's. */
  databaseCa: string | null;
  vapid: { publicKey: string; privateKey: string; subject: string } | null;
  cronSecret: string | null;
}

export function serverConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  // Server-only: the browser gets the public key from /api/push/config at runtime.
  const pub = env.VAPID_PUBLIC_KEY;
  const priv = env.VAPID_PRIVATE_KEY;
  const subject = env.VAPID_SUBJECT;
  return {
    databaseUrl: env.DATABASE_URL || null,
    databaseCa: env.DATABASE_CA?.includes("BEGIN CERTIFICATE") ? env.DATABASE_CA : null,
    vapid: pub && priv && subject ? { publicKey: pub, privateKey: priv, subject } : null,
    cronSecret: env.CRON_SECRET && env.CRON_SECRET.length >= 32 ? env.CRON_SECRET : null,
  };
}

/** Push works only when the database and VAPID keys are configured. */
export function pushEnabled(cfg = serverConfig()): boolean {
  return Boolean(cfg.databaseUrl && cfg.vapid);
}
