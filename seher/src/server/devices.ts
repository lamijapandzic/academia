import { createHash, randomBytes } from "node:crypto";
import type { NotificationPrefs } from "@/lib/domain/notification-prefs";
import type { Queryable } from "./db";

export function newDeviceToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export interface DeviceRow {
  id: string;
  lang: "bs" | "tr";
  location_id: string;
  prefs: NotificationPrefs;
  planned_at: Date | null;
}

export async function findDevice(db: Queryable, token: string): Promise<DeviceRow | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const { rows } = await db.query<DeviceRow>(
    "update devices set last_seen_at = now() where token_hash = $1 returning id, lang, location_id, prefs, planned_at",
    [hashToken(token)],
  );
  return rows[0] ?? null;
}

export async function createDevice(db: Queryable, prefs: NotificationPrefs): Promise<{ id: string; token: string }> {
  const token = newDeviceToken();
  const { rows } = await db.query<{ id: string }>(
    "insert into devices (token_hash, lang, location_id, prefs) values ($1, $2, $3, $4) returning id",
    [hashToken(token), prefs.lang, prefs.cityId, JSON.stringify(prefs)],
  );
  return { id: rows[0].id, token };
}

/** Saving prefs clears planned_at so the next scheduler run re-plans this device. */
export async function updatePrefs(db: Queryable, deviceId: string, prefs: NotificationPrefs): Promise<void> {
  await db.query("update devices set lang = $2, location_id = $3, prefs = $4, planned_at = null where id = $1", [
    deviceId,
    prefs.lang,
    prefs.cityId,
    JSON.stringify(prefs),
  ]);
}

export async function upsertSubscription(
  db: Queryable,
  deviceId: string,
  sub: { endpoint: string; keys: { p256dh: string; auth: string } },
): Promise<void> {
  // An endpoint belongs to exactly one device; re-subscribing revives an expired one.
  await db.query(
    `insert into push_subscriptions (device_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)
     on conflict (endpoint) do update set device_id = excluded.device_id, p256dh = excluded.p256dh,
       auth = excluded.auth, expired_at = null`,
    [deviceId, sub.endpoint, sub.keys.p256dh, sub.keys.auth],
  );
}

export async function deleteDevice(db: Queryable, deviceId: string): Promise<void> {
  await db.query("delete from devices where id = $1", [deviceId]);
}
