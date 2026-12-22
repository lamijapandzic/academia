/**
 * Integration tests against a real PostgreSQL (16): migrations, RLS, device
 * API, planner, dispatcher, retries, expiry, rescheduling, concurrency.
 * Run with: TEST_DATABASE_URL=postgres://postgres@localhost:5432/postgres npm run test:db
 */
import { createStaff } from "./auth";
import { syncRegistry, transition } from "./content-admin";
import { createDecipheriv, createECDH, createHmac, randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { Client, Pool } from "pg";
import { generateVAPIDKeys } from "web-push";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { defaultNotificationPrefs, NOTIFICATION_CATEGORIES, type NotificationPrefs } from "@/lib/domain/notification-prefs";
import * as api from "./api";
import { createPushSender } from "./push-sender";
import { dispatchDue, planDue } from "./scheduler";
import { clearOfficialMemory, setSourceFetch } from "./official-times";

const ADMIN_URL = process.env.TEST_DATABASE_URL;
const ROOT = path.resolve(import.meta.dirname, "../..");
const DB = `seher_it_${process.pid}`;

// ── RFC 8291 decryption, i.e. what the browser does ────────────────────────
function makeSubscription(endpoint: string) {
  const ua = createECDH("prime256v1");
  ua.generateKeys();
  const auth = randomBytes(16);
  return {
    sub: { endpoint, keys: { p256dh: ua.getPublicKey().toString("base64url"), auth: auth.toString("base64url") } },
    decrypt(body: Buffer): string {
      const salt = body.subarray(0, 16);
      const idlen = body[20];
      const asPublic = body.subarray(21, 21 + idlen);
      const ciphertext = body.subarray(21 + idlen);
      const hmac = (key: Buffer, data: Buffer) => createHmac("sha256", key).update(data).digest();
      const ecdhSecret = ua.computeSecret(asPublic);
      const prkKey = hmac(auth, ecdhSecret);
      const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0"), ua.getPublicKey(), asPublic, Buffer.from([1])]);
      const ikm = hmac(prkKey, keyInfo);
      const prk = hmac(salt, ikm);
      const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
      const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
      const d = createDecipheriv("aes-128-gcm", cek, nonce);
      d.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
      const plain = Buffer.concat([d.update(ciphertext.subarray(0, ciphertext.length - 16)), d.final()]);
      const end = plain.lastIndexOf(2); // padding delimiter of the last record
      return plain.subarray(0, end).toString("utf8");
    },
  };
}

// ── Official timetable sources, served from fixtures ───────────────────────
const vaktija2026 = JSON.parse(readFileSync(path.join(ROOT, "test/fixtures/vaktija-ba-77-2026.json"), "utf8"));
const diyanetPage = readFileSync(path.join(ROOT, "test/fixtures/diyanet-9541.html"), "utf8");
let sourceUp = true;
const sourceCalls: string[] = [];
const sourceFetch = async (url: string) => {
  sourceCalls.push(url);
  if (!sourceUp) return new Response(null, { status: 503 });
  const v = /api\.vaktija\.ba\/vaktija\/v1\/(\d+)\/(\d{4})$/.exec(url);
  if (v) {
    // The IZ BiH takvim is the same table every year; reuse 2026 (Feb 29 copies Feb 28).
    const year = Number(v[2]);
    const mjesec = structuredClone(vaktija2026.mjesec);
    if (year % 4 === 0) mjesec[1].dan.push(mjesec[1].dan[27]);
    return Response.json({ id: Number(v[1]), lokacija: "X", godina: year, mjesec });
  }
  if (url.startsWith("https://namazvakitleri.diyanet.gov.tr/")) return new Response(diyanetPage);
  return new Response(null, { status: 404 });
};

// ── Fake push service ──────────────────────────────────────────────────────
interface Received {
  endpoint: string;
  headers: Record<string, string>;
  body: Buffer;
}
const received: Received[] = [];
let statusFor: (endpoint: string) => number = () => 201;
const fakeFetch: typeof fetch = async (input, init) => {
  const endpoint = String(input);
  const headers = Object.fromEntries(Object.entries((init?.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), String(v)]));
  received.push({ endpoint, headers, body: Buffer.from(init?.body as Uint8Array) });
  return new Response(null, { status: statusFor(endpoint) });
};

const vapid = { ...generateVAPIDKeys(), subject: "mailto:ops@seher.test" };
let pool: Pool;
let now = new Date("2027-11-25T06:00:00Z");
const deps: api.ApiDeps = {
  pool: () => pool,
  config: () => ({ databaseUrl: "set", databaseCa: null, vapid, cronSecret: "x".repeat(40) }),
  sender: () => createPushSender(vapid, fakeFetch),
  now: () => now,
};

function req(method: string, url: string, body?: unknown, token?: string, origin = "http://app.test") {
  return new Request(`http://app.test${url}`, {
    method,
    headers: {
      host: "app.test",
      origin,
      "content-type": "application/json",
      "x-forwarded-for": `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function prefsWith(cats: string[], patch: Partial<NotificationPrefs> = {}): NotificationPrefs {
  const p = defaultNotificationPrefs("bs", "sarajevo");
  return { ...p, quietHours: null, categories: Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c, cats.includes(c)])) as NotificationPrefs["categories"], ...patch };
}

async function register(prefs: NotificationPrefs, endpoint: string) {
  const s = makeSubscription(endpoint);
  const res = await api.register(req("POST", "/api/push/register", { subscription: s.sub, prefs }), deps);
  expect(res.status).toBe(201);
  const { token } = (await res.json()) as { token: string };
  return { token, ...s };
}

describe.skipIf(!ADMIN_URL)("scheduler + API on PostgreSQL", () => {
  beforeAll(async () => {
    setSourceFetch(sourceFetch);
    const admin = new Client({ connectionString: ADMIN_URL });
    await admin.connect();
    await admin.query(`drop database if exists ${DB}`);
    await admin.query(`create database ${DB}`);
    await admin.end();
    const url = new URL(ADMIN_URL!);
    url.pathname = `/${DB}`;
    pool = new Pool({ connectionString: url.toString(), max: 6 });
    await pool.query(readFileSync(path.join(ROOT, "supabase/tests/00_supabase_shim.sql"), "utf8"));
    for (const f of readdirSync(path.join(ROOT, "supabase/migrations")).sort()) {
      await pool.query(readFileSync(path.join(ROOT, "supabase/migrations", f), "utf8"));
    }
    // Production content mode (the default) sends only published texts: a reviewer
    // publishes the notification templates, as in a real deployment.
    const { id } = await createStaff(pool, null, { email: "publisher@seher.test", name: "P", role: "reviewer" });
    const reviewer = { id, email: "publisher@seher.test", name: "P", role: "reviewer" as const, mustChangePassword: false };
    await syncRegistry(pool, id);
    const { rows } = await pool.query<{ key: string }>("select key from content_items where kind = 'template'");
    for (const { key } of rows) {
      expect(await transition(pool, reviewer, { key, action: "approve" })).toMatchObject({ ok: true });
      expect(await transition(pool, reviewer, { key, action: "publish" })).toMatchObject({ ok: true });
    }
  });

  afterAll(async () => {
    setSourceFetch(null);
    await pool?.end();
    if (!ADMIN_URL) return;
    const admin = new Client({ connectionString: ADMIN_URL });
    await admin.connect();
    await admin.query(`drop database if exists ${DB}`);
    await admin.end();
  });

  beforeEach(async () => {
    received.length = 0;
    statusFor = () => 201;
    now = new Date("2027-11-25T06:00:00Z");
    sourceUp = true;
    sourceCalls.length = 0;
    clearOfficialMemory();
    await pool.query("delete from devices; delete from event_occurrences; delete from prayer_days;");
  });

  it("plans prayer reminders at the official IZ BiH time and stores the table", async () => {
    await register(prefsWith(["prayer"], { prayers: ["dhuhr"], prayerMinutesBefore: 0 }), "https://push.test/a");
    const { rows } = await pool.query<{ send_at: Date; body: string }>(
      "select send_at, payload->>'body' as body from notification_jobs where category = 'prayer' order by send_at limit 1",
    );
    // IZ BiH table (fixture), Sarajevo, 25 Nov: podne 11:34 (CET = UTC+1).
    expect(rows[0].send_at.toISOString()).toBe("2027-11-25T10:34:00.000Z");
    expect(rows[0].body).toContain("11:34");
    const stored = await pool.query("select count(*)::int as n, min(source::text) as s from prayer_days where location_id = 'sarajevo'");
    expect(stored.rows[0]).toMatchObject({ s: "izbih" });
    expect(stored.rows[0].n).toBeGreaterThan(365);
  });

  it("uses Diyanet for Türkiye and asks the source again only when the stored table is old", async () => {
    await register(prefsWith(["prayer"], { cityId: "istanbul", prayers: ["dhuhr"], prayerMinutesBefore: 0 }), "https://push.test/a");
    const { rows } = await pool.query<{ send_at: Date }>("select send_at from notification_jobs where category = 'prayer' order by send_at limit 1");
    // Diyanet, İstanbul, 25 Kasım 2027: öğle 12:56 (TRT = UTC+3).
    expect(rows[0].send_at.toISOString()).toBe("2027-11-25T09:56:00.000Z");
    const calls = sourceCalls.length;
    clearOfficialMemory();
    now = new Date(now.getTime() + 2 * 3600000);
    await planDue(pool, new Date(now.getTime() + 2 * 3600000));
    expect(sourceCalls.length).toBe(calls); // served from prayer_days
  });

  it("never plans prayer reminders at estimated times when the official source was never reachable", async () => {
    sourceUp = false;
    await register(prefsWith(["prayer", "event"], { prayers: ["dhuhr"], prayerMinutesBefore: 0 }), "https://push.test/a");
    const prayer = await pool.query("select count(*)::int as n from notification_jobs where category = 'prayer'");
    expect(prayer.rows[0].n).toBe(0);
    const events = await pool.query("select count(*)::int as n from notification_jobs where category = 'event'");
    expect(events.rows[0].n).toBeGreaterThan(0);
  });

  it("registers a device, stores only the token hash, and plans reminders at once", async () => {
    const { token } = await register(prefsWith(["event"]), "https://push.test/a");
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const { rows } = await pool.query("select token_hash from devices");
    expect(rows[0].token_hash).not.toContain(token);
    const jobs = await pool.query("select payload->>'body' as body from notification_jobs where event_slug = 'raghaib' order by send_at");
    expect(jobs.rows.map((r) => r.body)).toEqual([
      "Približava se Lejletul-regaib. Upoznaj se s njenim značajem i pripremi se za dane koji dolaze.",
    ]);
  });

  it("re-planning never duplicates jobs", async () => {
    await register(prefsWith(["event", "prayer"]), "https://push.test/a");
    const count = async () => (await pool.query("select count(*)::int as n from notification_jobs")).rows[0].n as number;
    const before = await count();
    await pool.query("update devices set planned_at = null");
    await planDue(pool, now);
    await pool.query("update devices set planned_at = null");
    await planDue(pool, now);
    expect(await count()).toBe(before);
    const dupes = await pool.query("select dedupe_key from notification_jobs group by dedupe_key having count(*) > 1");
    expect(dupes.rowCount).toBe(0);
  });

  it("delivers an encrypted, VAPID-signed push that decrypts to the job payload", async () => {
    const dev = await register(prefsWith(["event"]), "https://push.test/a");
    now = new Date("2027-11-26T08:00:30Z"); // 09:00:30 Sarajevo: the 7-day reminder is due
    const stats = await dispatchDue(pool, now, deps.sender());
    expect(stats.sent).toBe(1);
    expect(received).toHaveLength(1);
    const r = received[0];
    expect(r.headers["content-encoding"]).toBe("aes128gcm");
    expect(r.headers["authorization"]).toMatch(/^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
    expect(r.headers["ttl"]).toBe(String(6 * 3600));
    const payload = JSON.parse(dev.decrypt(r.body));
    expect(payload).toMatchObject({ title: "Lejletul-regaib", url: "/calendar/raghaib" });
    const job = await pool.query("select state, attempts, sent_at from notification_jobs where state = 'sent'");
    expect(job.rows[0]).toMatchObject({ state: "sent", attempts: 1 });
    const del = await pool.query("select http_status from notification_deliveries");
    expect(del.rows).toEqual([{ http_status: 201 }]);
    // Running again sends nothing more.
    expect((await dispatchDue(pool, now, deps.sender())).claimed).toBe(0);
  });

  it("expires a subscription on 410 and stops planning for that device", async () => {
    await register(prefsWith(["event"]), "https://push.test/gone");
    statusFor = () => 410;
    now = new Date("2027-11-26T08:00:30Z");
    const stats = await dispatchDue(pool, now, deps.sender());
    expect(stats.expiredSubscriptions).toBe(1);
    const sub = await pool.query("select expired_at from push_subscriptions");
    expect(sub.rows[0].expired_at).not.toBeNull();
    const job = await pool.query("select state, last_error from notification_jobs where attempts > 0");
    expect(job.rows[0]).toEqual({ state: "failed", last_error: "subscription expired" });
    await pool.query("update devices set planned_at = null");
    expect((await planDue(pool, now)).devices).toBe(0);
  });

  it("retries 503 with back-off 1/5/30 min, then fails", async () => {
    await register(prefsWith(["event"]), "https://push.test/flaky");
    statusFor = () => 503;
    let t = new Date("2027-11-26T08:00:30Z");
    const run = async () => dispatchDue(pool, t, deps.sender());
    expect((await run()).retried).toBe(1);
    const next = async () => (await pool.query("select attempts, next_attempt_at, state from notification_jobs where attempts > 0")).rows[0];
    expect((await next()).attempts).toBe(1);
    expect((await run()).claimed).toBe(0); // not before the back-off
    for (const minutes of [1, 5, 30]) {
      t = new Date(t.getTime() + minutes * 60000);
      await run();
    }
    expect(await next()).toMatchObject({ attempts: 4, state: "failed" });
  });

  it("drops stale prayer reminders instead of sending them late", async () => {
    await register(prefsWith(["prayer"], { prayers: ["dhuhr"], prayerMinutesBefore: 0 }), "https://push.test/a");
    const job = (await pool.query("select send_at from notification_jobs order by send_at limit 1")).rows[0];
    now = new Date(job.send_at.getTime() + 60 * 60000);
    const stats = await dispatchDue(pool, now, deps.sender());
    expect(stats.stale).toBeGreaterThan(0);
    expect(received).toHaveLength(0);
  });

  it("reschedules when a reviewer confirms a different official date", async () => {
    await register(prefsWith(["event"], { eventOffsets: [7, 3, 1, 0] }), "https://push.test/a");
    const before = await pool.query("select id from notification_jobs where event_slug = 'raghaib' and state = 'pending'");
    expect(before.rowCount).toBe(1);
    const { id: reviewer } = await createStaff(pool, null, { email: `r${Date.now()}@seher.test`, name: "R", role: "reviewer" });
    await pool.query(
      "insert into event_occurrences (event_slug, country, hijri_year, gregorian_date, status) values ('raghaib', 'BA', 1449, '2027-12-02', 'estimated')",
    );
    await pool.query(
      "update event_occurrences set gregorian_date = '2027-12-09', status = 'confirmed', authority_ref = 'IZ BiH, takvim 2027', verified_by = $1, verified_at = now()",
      [reviewer],
    );
    const cancelled = await pool.query("select state, last_error from notification_jobs where id = $1", [before.rows[0].id]);
    expect(cancelled.rows[0]).toEqual({ state: "cancelled", last_error: "event date changed" });
    await planDue(pool, now);
    // The 7-day reminder now falls on 3 Dec (7 days before 10 Dec, the day after the evening).
    const after = await pool.query("select to_char(send_at at time zone 'Europe/Sarajevo', 'YYYY-MM-DD HH24:MI') as t from notification_jobs where event_slug = 'raghaib' and state = 'pending'");
    expect(after.rows.map((r) => r.t)).toEqual([]); // outside the 3-day horizon from 25 Nov
    now = new Date("2027-12-02T00:00:00Z");
    await pool.query("update devices set planned_at = null");
    await planDue(pool, now);
    const later = await pool.query("select to_char(send_at at time zone 'Europe/Sarajevo', 'YYYY-MM-DD HH24:MI') as t from notification_jobs where event_slug = 'raghaib' and state = 'pending' order by send_at");
    expect(later.rows.map((r) => r.t)).toEqual(["2027-12-03 09:00"]);
  });

  it("recovers jobs stuck in 'sending' after a crash, using the database clock", async () => {
    await register(prefsWith(["event"]), "https://push.test/a");
    now = new Date("2027-11-26T08:00:30Z");
    await pool.query("update notification_jobs set state = 'sending', updated_at = now() - interval '11 minutes' where event_slug = 'raghaib'");
    // touch trigger would reset updated_at; write it again without the trigger
    await pool.query("alter table notification_jobs disable trigger notification_jobs_touch");
    await pool.query("update notification_jobs set updated_at = now() - interval '11 minutes' where state = 'sending'");
    await pool.query("alter table notification_jobs enable trigger notification_jobs_touch");
    expect((await dispatchDue(pool, now, deps.sender())).sent).toBe(1);
  });

  it("two concurrent dispatchers send each job exactly once", async () => {
    for (let i = 0; i < 5; i++) await register(prefsWith(["event"]), `https://push.test/c${i}`);
    now = new Date("2027-11-26T08:00:30Z");
    const [a, b] = await Promise.all([dispatchDue(pool, now, deps.sender()), dispatchDue(pool, now, deps.sender())]);
    expect(a.sent + b.sent).toBe(5);
    expect(received).toHaveLength(5);
  });

  it("protects the API: origin, validation, tokens, cron secret", async () => {
    const s = makeSubscription("https://push.test/a");
    const prefs = prefsWith(["event"]);
    expect((await api.register(req("POST", "/api/push/register", { subscription: s.sub, prefs }, undefined, "https://evil.test"), deps)).status).toBe(403);
    expect((await api.register(req("POST", "/api/push/register", { subscription: { ...s.sub, endpoint: "http://insecure" }, prefs }), deps)).status).toBe(422);
    expect((await api.savePrefs(req("PUT", "/api/push/prefs", { prefs }, "A".repeat(43)), deps)).status).toBe(401);
    expect((await api.cron(new Request("http://app.test/api/cron/notifications", { headers: { authorization: "Bearer wrong" } }), deps)).status).toBe(401);
    const ok = await api.cron(new Request("http://app.test/api/cron/notifications", { headers: { authorization: `Bearer ${"x".repeat(40)}` } }), deps);
    expect(ok.status).toBe(200);
  });

  it("updates prefs, language and city through the token, and unregisters", async () => {
    const dev = await register(prefsWith(["event"]), "https://push.test/a");
    const tr = prefsWith(["event"], { lang: "tr", cityId: "istanbul" });
    expect((await api.savePrefs(req("PUT", "/api/push/prefs", { prefs: tr }, dev.token), deps)).status).toBe(200);
    const body = (await pool.query("select payload->>'body' as b from notification_jobs where state = 'pending' and event_slug = 'raghaib'")).rows[0].b;
    expect(body).toBe("Regaip Kandili yaklaşıyor. Önemini öğren ve önümüzdeki günlere hazırlan.");
    const st = await api.status(req("GET", "/api/push/status", undefined, dev.token), deps);
    expect(((await st.json()) as { activeSubscriptions: number }).activeSubscriptions).toBe(1);
    expect((await api.unregister(req("DELETE", "/api/push/register", undefined, dev.token), deps)).status).toBe(200);
    expect((await pool.query("select count(*)::int as n from notification_jobs")).rows[0].n).toBe(0);
  });

  it("RLS: clients cannot read devices, subscriptions or jobs; only published content is public", async () => {
    await register(prefsWith(["event"]), "https://push.test/a");
    await pool.query(
      "insert into content_items (kind, reference, evidence, status) values ('hadith', 'Buhari, 1', 'sahih', 'awaiting_verification')",
    );
    const published = (await pool.query<{ n: number }>("select count(*)::int as n from content_items where status = 'published'")).rows[0].n;
    expect(published).toBeGreaterThan(0);
    const c = await pool.connect();
    try {
      for (const role of ["anon", "authenticated"]) {
        await c.query("begin");
        await c.query(`set local role ${role}`);
        await c.query("select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true)");
        for (const table of ["devices", "push_subscriptions", "notification_jobs", "notification_deliveries"]) {
          const r = await c.query(`select count(*)::int as n from ${table}`);
          expect(r.rows[0].n, `${role} reads ${table}`).toBe(0);
        }
        // Content: only published rows (the templates published in beforeAll), never the awaiting hadith.
        const visible = await c.query<{ status: string; n: number }>("select status, count(*)::int as n from content_items group by status");
        expect(visible.rows, `${role} reads content_items`).toEqual([{ status: "published", n: published }]);
        await expect(c.query("insert into devices (token_hash, location_id, prefs) values (repeat('a', 64), 'sarajevo', '{}')")).rejects.toThrow(/row-level security/);
        await c.query("rollback");
      }
    } finally {
      c.release();
    }
  });

  it("refuses to publish content without an approving review", async () => {
    await expect(
      pool.query("insert into content_items (kind, reference, evidence, status) values ('dua', 'Muslim, 2708', 'sahih', 'published')"),
    ).rejects.toThrow(/no approving verification/);
  });
});
