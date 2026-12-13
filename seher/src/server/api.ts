/**
 * Route logic, separated from Next's route files so it can be tested with
 * plain Request objects against a real database.
 */
import { timingSafeEqual } from "node:crypto";
import type { Pool } from "pg";
import { z } from "zod";
import { notificationPrefsSchema } from "@/lib/domain/notification-prefs";
import { createDevice, deleteDevice, findDevice, updatePrefs, upsertSubscription } from "./devices";
import { serverConfig, type ServerConfig } from "./env";
import { bearer, clientKey, createLimiter, error, isCrossOrigin, json, readJson } from "./http";
import { getPool } from "./db";
import { createPushSender, type PushSender } from "./push-sender";
import { dispatchDue, loadPlanContext, planDevice, planDue } from "./scheduler";

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(1000).startsWith("https://"),
  keys: z.object({
    p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/),
    auth: z.string().regex(/^[A-Za-z0-9_-]{16,32}$/),
  }),
});

const registerSchema = z.object({ subscription: subscriptionSchema, prefs: notificationPrefsSchema });
const prefsBodySchema = z.object({ prefs: notificationPrefsSchema });

const registerLimit = createLimiter(10, 60 * 60 * 1000);
const writeLimit = createLimiter(60, 60 * 1000);
const testLimit = createLimiter(5, 60 * 60 * 1000);

export interface ApiDeps {
  pool: () => Pool;
  config: () => ServerConfig;
  sender: () => PushSender;
  now: () => Date;
}

function enabled(deps: ApiDeps) {
  const c = deps.config();
  return Boolean(c.databaseUrl && c.vapid);
}

export async function getConfig(deps: ApiDeps): Promise<Response> {
  const c = deps.config();
  return json({ enabled: enabled(deps), publicKey: c.vapid?.publicKey ?? null });
}

/** Register a device (no token) or update its subscription + prefs (with token). */
export async function register(req: Request, deps: ApiDeps): Promise<Response> {
  if (isCrossOrigin(req)) return error(403, "cross_origin");
  if (!enabled(deps)) return error(503, "push_unavailable");
  const body = await readJson(req, registerSchema);
  if (!body.ok) return body.res;
  const pool = deps.pool();
  const token = bearer(req);
  const existing = token ? await findDevice(pool, token) : null;
  if (!existing && !registerLimit(clientKey(req))) return error(429, "rate_limited");
  let deviceId: string;
  let newToken: string | null = null;
  if (existing) {
    deviceId = existing.id;
    await updatePrefs(pool, deviceId, body.data.prefs);
  } else {
    const created = await createDevice(pool, body.data.prefs);
    deviceId = created.id;
    newToken = created.token;
  }
  await upsertSubscription(pool, deviceId, body.data.subscription);
  // Plan immediately so reminders exist even before the next cron tick.
  await planDevice(pool, { id: deviceId, lang: body.data.prefs.lang, location_id: body.data.prefs.cityId, prefs: body.data.prefs, planned_at: null }, deps.now(), await loadPlanContext(pool));
  return json({ ok: true, ...(newToken ? { token: newToken } : {}) }, newToken ? 201 : 200);
}

export async function savePrefs(req: Request, deps: ApiDeps): Promise<Response> {
  if (isCrossOrigin(req)) return error(403, "cross_origin");
  if (!enabled(deps)) return error(503, "push_unavailable");
  if (!writeLimit(clientKey(req))) return error(429, "rate_limited");
  const token = bearer(req);
  const pool = deps.pool();
  const device = token ? await findDevice(pool, token) : null;
  if (!device) return error(401, "unknown_device");
  const body = await readJson(req, prefsBodySchema);
  if (!body.ok) return body.res;
  await updatePrefs(pool, device.id, body.data.prefs);
  await planDevice(pool, { ...device, prefs: body.data.prefs, planned_at: null }, deps.now(), await loadPlanContext(pool));
  return json({ ok: true });
}

export async function unregister(req: Request, deps: ApiDeps): Promise<Response> {
  if (isCrossOrigin(req)) return error(403, "cross_origin");
  if (!enabled(deps)) return error(503, "push_unavailable");
  const token = bearer(req);
  const pool = deps.pool();
  const device = token ? await findDevice(pool, token) : null;
  if (!device) return error(401, "unknown_device");
  await deleteDevice(pool, device.id);
  return json({ ok: true });
}

/** Queue a test notification for right now and deliver it immediately. */
export async function sendTest(req: Request, deps: ApiDeps): Promise<Response> {
  if (isCrossOrigin(req)) return error(403, "cross_origin");
  if (!enabled(deps)) return error(503, "push_unavailable");
  const token = bearer(req);
  const pool = deps.pool();
  const device = token ? await findDevice(pool, token) : null;
  if (!device) return error(401, "unknown_device");
  if (!testLimit(device.id)) return error(429, "rate_limited");
  const now = deps.now();
  const title = device.lang === "tr" ? "Seher" : "Seher";
  const body = device.lang === "tr" ? "Bildirimler çalışıyor." : "Obavještenja rade.";
  await pool.query(
    "insert into notification_jobs (device_id, dedupe_key, category, send_at, payload) values ($1, $2, 'event', $3, $4)",
    [device.id, `${device.id}|test|${now.toISOString()}`, now, JSON.stringify({ title, body, url: "/settings/notifications", tag: "test" })],
  );
  const stats = await dispatchDue(pool, now, deps.sender(), 50);
  return json({ ok: true, sent: stats.sent > 0 });
}

/** Last deliveries for this device: lets users see that reminders are tracked. */
export async function status(req: Request, deps: ApiDeps): Promise<Response> {
  if (!enabled(deps)) return error(503, "push_unavailable");
  const token = bearer(req);
  const pool = deps.pool();
  const device = token ? await findDevice(pool, token) : null;
  if (!device) return error(401, "unknown_device");
  const { rows } = await pool.query(
    `select category, send_at, state, payload->>'title' as title from notification_jobs
      where device_id = $1 and state <> 'cancelled' and dedupe_key not like '%|test|%'
      order by abs(extract(epoch from send_at - now())) limit 12`,
    [device.id],
  );
  const subs = await pool.query<{ n: number }>("select count(*)::int as n from push_subscriptions where device_id = $1 and expired_at is null", [device.id]);
  return json({ jobs: rows, activeSubscriptions: subs.rows[0].n });
}

/** Cron entry point. Authorised by a shared secret, compared in constant time. */
export async function cron(req: Request, deps: ApiDeps): Promise<Response> {
  const secret = deps.config().cronSecret;
  const given = bearer(req) ?? "";
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) return error(401, "unauthorized");
  if (!enabled(deps)) return error(503, "push_unavailable");
  const now = deps.now();
  const plan = await planDue(deps.pool(), now);
  const dispatch = await dispatchDue(deps.pool(), now, deps.sender());
  return json({ ok: true, at: now.toISOString(), plan, dispatch });
}

export function defaultDeps(): ApiDeps {
  return {
    pool: getPool,
    config: () => serverConfig(),
    sender: () => {
      const v = serverConfig().vapid;
      if (!v) throw new Error("VAPID not configured");
      return createPushSender(v);
    },
    now: () => new Date(),
  };
}
