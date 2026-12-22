/**
 * Server-side scheduler. Runs from a cron trigger (every minute), never from
 * the app being open. Prayer, sehur and iftar reminders use the official
 * timetables (IZ BiH / Diyanet, refreshed from the source every 12 h):
 *   1. plan:     re-plan devices whose plan is older than an hour (or reset),
 *                reconciling against stored jobs (dedupe keys are unique in SQL)
 *   2. dispatch: claim due jobs with FOR UPDATE SKIP LOCKED (safe if two runs
 *                overlap), send to every live subscription, record deliveries,
 *                retry with back-off, expire 404/410 subscriptions.
 */
import type { Published } from "@/content/review";
import { publishedMap } from "./content-admin";
import type { Pool, PoolClient } from "pg";
import { CONTENT_MODE } from "@/content/mode";
import { cityById, type CountryCode } from "@/lib/domain/cities";
import type { OfficialTimes } from "@/lib/domain/official-times";
import type { VerifiedDate, EventId } from "@/lib/domain/events";
import type { NotificationCategory } from "@/lib/domain/notification-prefs";
import { notificationPrefsSchema } from "@/lib/domain/notification-prefs";
import {
  classifyPushResponse,
  isStale,
  MAX_ATTEMPTS,
  nextRetryAt,
  planNotifications,
  reconcile,
  type PlannedJob,
  type StoredJob,
} from "@/lib/domain/notifications";
import type { DeviceRow } from "./devices";
import { getOfficial } from "./official-times";
import type { PushSender, PushSubscriptionRow } from "./push-sender";

const REPLAN_AFTER_MS = 60 * 60 * 1000;

async function tx<T>(pool: Pool, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}

export async function loadOverrides(db: Pick<Pool, "query">): Promise<VerifiedDate[]> {
  const { rows } = await db.query<{
    event_slug: EventId;
    country: CountryCode;
    hijri_year: number;
    date: string;
    status: "announced" | "confirmed";
    authority_ref: string;
    verified_by: string;
    verified_at: Date;
  }>(
    `select event_slug, country, hijri_year, to_char(gregorian_date, 'YYYY-MM-DD') as date, status, authority_ref,
            verified_by::text, verified_at
       from event_occurrences where status <> 'estimated'`,
  );
  return rows.map((r) => ({
    eventId: r.event_slug,
    country: r.country,
    hijriYear: r.hijri_year,
    date: r.date,
    status: r.status,
    authorityRef: r.authority_ref,
    verifiedBy: r.verified_by,
    verifiedAt: r.verified_at.toISOString(),
  }));
}

function insertJob(c: PoolClient, deviceId: string, j: PlannedJob) {
  return c.query(
    `insert into notification_jobs (device_id, dedupe_key, category, event_slug, hijri_year, send_at, payload)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (dedupe_key) do update
       set send_at = excluded.send_at, payload = excluded.payload, event_slug = excluded.event_slug,
           hijri_year = excluded.hijri_year, state = 'pending', attempts = 0, next_attempt_at = null, last_error = null
     -- A cancelled job (e.g. the date moved) is revived; sent/failed ones never repeat.
     where notification_jobs.state = 'cancelled'`,
    [deviceId, j.key, j.category, j.eventSlug, j.hijriYear, j.sendAt, JSON.stringify(j.payload)],
  );
}

export interface PlanContext {
  overrides: VerifiedDate[];
  published: Published;
  /** Official timetables per city, loaded on first use during this planning run. */
  official: Map<string, OfficialTimes | null>;
}

/** Officially recorded dates and reviewer-published texts, loaded once per planning run. */
export async function loadPlanContext(db: Pick<Pool, "query">): Promise<PlanContext> {
  const [overrides, published] = await Promise.all([loadOverrides(db), publishedMap(db)]);
  return { overrides, published, official: new Map() };
}

async function officialFor(pool: Pool, cityId: string, now: Date, ctx: PlanContext): Promise<OfficialTimes | null> {
  if (ctx.official.has(cityId)) return ctx.official.get(cityId)!;
  const city = cityById(cityId);
  const t = city ? await getOfficial(city, now, { db: pool }) : null;
  ctx.official.set(cityId, t);
  return t;
}

/**
 * Notifications carry no status label, so they only ever contain texts a reviewer
 * published, whatever the app shows. NOTIFY_CONTENT_MODE=preview is for tests.
 */
const NOTIFY_MODE: typeof CONTENT_MODE = process.env.NOTIFY_CONTENT_MODE === "preview" ? "preview" : "production";

export async function planDevice(pool: Pool, device: DeviceRow, now: Date, ctx: PlanContext, mode = NOTIFY_MODE) {
  const prefs = notificationPrefsSchema.parse(device.prefs);
  const official = await officialFor(pool, prefs.cityId, now, ctx);
  const planned = planNotifications(device.id, prefs, { now, overrides: ctx.overrides, published: ctx.published, mode, official });
  return tx(pool, async (c) => {
    // Lock the device row so concurrent planners for it serialise.
    await c.query("select 1 from devices where id = $1 for update", [device.id]);
    const { rows } = await c.query<{ id: string; dedupe_key: string; send_at: Date; payload: StoredJob["payload"]; state: StoredJob["state"] }>(
      "select id, dedupe_key, send_at, payload, state from notification_jobs where device_id = $1 and send_at > $2",
      [device.id, new Date(now.getTime() - 86400000)],
    );
    const stored: StoredJob[] = rows.map((r) => ({ id: r.id, key: r.dedupe_key, sendAt: r.send_at, payload: r.payload, state: r.state }));
    const diff = reconcile(stored, planned, now);
    for (const j of diff.insert) await insertJob(c, device.id, j);
    for (const u of diff.update) {
      await c.query(
        "update notification_jobs set send_at = $2, payload = $3, state = 'pending', attempts = 0, next_attempt_at = null, last_error = null where id = $1 and state in ('pending', 'cancelled')",
        [u.id, u.job.sendAt, JSON.stringify(u.job.payload)],
      );
    }
    if (diff.cancel.length) {
      await c.query("update notification_jobs set state = 'cancelled', last_error = 'no longer planned' where id = any($1) and state = 'pending'", [diff.cancel]);
    }
    await c.query("update devices set planned_at = $2 where id = $1", [device.id, now]);
    return { inserted: diff.insert.length, updated: diff.update.length, cancelled: diff.cancel.length };
  });
}

export async function planDue(pool: Pool, now: Date, limit = 200) {
  const ctx = await loadPlanContext(pool);
  const { rows } = await pool.query<DeviceRow>(
    `select d.id, d.lang, d.location_id, d.prefs, d.planned_at from devices d
      where (d.planned_at is null or d.planned_at < $1)
        and exists (select 1 from push_subscriptions s where s.device_id = d.id and s.expired_at is null)
      order by d.planned_at nulls first limit $2`,
    [new Date(now.getTime() - REPLAN_AFTER_MS), limit],
  );
  const totals = { devices: 0, inserted: 0, updated: 0, cancelled: 0, errors: 0 };
  for (const d of rows) {
    try {
      const r = await planDevice(pool, d, now, ctx);
      totals.devices++;
      totals.inserted += r.inserted;
      totals.updated += r.updated;
      totals.cancelled += r.cancelled;
    } catch (e) {
      totals.errors++;
      console.error("plan failed", d.id, e);
    }
  }
  return totals;
}

interface ClaimedJob {
  id: string;
  device_id: string;
  category: NotificationCategory;
  send_at: Date;
  payload: object;
  attempts: number;
}

export async function dispatchDue(pool: Pool, now: Date, send: PushSender, limit = 500) {
  // Crash recovery: a run that died mid-send leaves jobs in 'sending'.
  // Uses the database clock: updated_at is written by the database, not by `now`.
  await pool.query("update notification_jobs set state = 'pending' where state = 'sending' and updated_at < now() - interval '10 minutes'");

  const { rows: jobs } = await pool.query<ClaimedJob>(
    // A locking CTE is evaluated exactly once (an IN-subquery with LIMIT can be
    // re-scanned and hand the same row to two runs); the state guard is a second fence.
    `with due as materialized (
       select id from notification_jobs
        where state = 'pending' and coalesce(next_attempt_at, send_at) <= $1
        order by coalesce(next_attempt_at, send_at) limit $2 for update skip locked)
     update notification_jobs j set state = 'sending'
       from due where j.id = due.id and j.state = 'pending'
     returning j.id, j.device_id, j.category, j.send_at, j.payload, j.attempts`,
    [now, limit],
  );

  const stats = { claimed: jobs.length, sent: 0, retried: 0, failed: 0, stale: 0, expiredSubscriptions: 0 };
  for (const job of jobs) {
    if (isStale(job.category, job.send_at, now)) {
      await pool.query("update notification_jobs set state = 'cancelled', last_error = 'stale' where id = $1", [job.id]);
      stats.stale++;
      continue;
    }
    const { rows: subs } = await pool.query<PushSubscriptionRow>(
      "select id, endpoint, p256dh, auth from push_subscriptions where device_id = $1 and expired_at is null",
      [job.device_id],
    );
    if (!subs.length) {
      await pool.query("update notification_jobs set state = 'failed', last_error = 'no active subscription' where id = $1", [job.id]);
      stats.failed++;
      continue;
    }
    const outcomes: string[] = [];
    let lastError = "";
    for (const sub of subs) {
      const r = await send(sub, job.payload, { category: job.category });
      const outcome = classifyPushResponse(r.status);
      outcomes.push(outcome);
      if (r.error) lastError = r.error;
      await pool.query("insert into notification_deliveries (job_id, subscription_id, http_status, error) values ($1, $2, $3, $4)", [
        job.id,
        sub.id,
        r.status,
        r.error ?? null,
      ]);
      if (outcome === "expired") {
        await pool.query("update push_subscriptions set expired_at = $2 where id = $1", [sub.id, now]);
        stats.expiredSubscriptions++;
      }
    }
    if (outcomes.includes("sent")) {
      await pool.query("update notification_jobs set state = 'sent', sent_at = $2, attempts = attempts + 1, last_error = null where id = $1", [job.id, now]);
      stats.sent++;
    } else if (outcomes.includes("retry")) {
      const attempts = job.attempts + 1;
      const retryAt = attempts < MAX_ATTEMPTS ? nextRetryAt(attempts, now) : null;
      await pool.query(
        "update notification_jobs set state = $2, attempts = $3, next_attempt_at = $4, last_error = $5 where id = $1",
        [job.id, retryAt ? "pending" : "failed", attempts, retryAt, lastError || "retry"],
      );
      if (retryAt) stats.retried++;
      else stats.failed++;
    } else {
      await pool.query("update notification_jobs set state = 'failed', attempts = attempts + 1, last_error = $2 where id = $1", [
        job.id,
        outcomes.every((o) => o === "expired") ? "subscription expired" : lastError || "rejected",
      ]);
      stats.failed++;
    }
  }
  return stats;
}
