import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { registry } from "@/content/registry";
import { ADMIN_URL, createTestDb } from "../../test/pg";
import { adminRoute, contentStatus } from "./admin-api";
import type { ApiDeps } from "./api";
import { createStaff } from "./auth";
import { estimateFor } from "./content-admin";

let pool: Pool;
let drop: () => Promise<void>;
const deps: ApiDeps = {
  pool: () => pool,
  config: () => ({ databaseUrl: "set", databaseCa: null, vapid: null, cronSecret: null }),
  sender: () => {
    throw new Error("no push here");
  },
  now: () => new Date(),
};

let ip = 0;
function call(method: "GET" | "POST", action: string, opts: { body?: unknown; cookie?: string; origin?: string; query?: string } = {}) {
  const req = new Request(`http://app.test/api/admin/${action}${opts.query ?? ""}`, {
    method,
    headers: {
      host: "app.test",
      origin: opts.origin ?? "http://app.test",
      "content-type": "application/json",
      "x-forwarded-for": `10.1.${Math.floor(ip / 250)}.${ip++ % 250}`,
      ...(opts.cookie ? { cookie: opts.cookie } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  return adminRoute(method, action, req, deps);
}

async function signIn(email: string, password: string): Promise<string> {
  const res = await call("POST", "login", { body: { email, password } });
  expect(res.status).toBe(200);
  const cookie = res.headers.get("set-cookie")!;
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Strict/);
  return cookie.split(";")[0];
}

/** Creates a member and completes the forced password change; returns a session cookie. */
async function member(role: "editor" | "reviewer" | "admin", email: string) {
  const { id, password } = await createStaff(pool, null, { email, name: `${role} ${email}`, role });
  let cookie = await signIn(email, password);
  expect((await call("GET", "dashboard", { cookie })).status).toBe(403); // must change password first
  const res = await call("POST", "password", { cookie, body: { current: password, next: `${password}-novo-1234` } });
  expect(res.status).toBe(200);
  cookie = await signIn(email, `${password}-novo-1234`);
  return { id, cookie };
}

describe.skipIf(!ADMIN_URL)("admin panel API on PostgreSQL", () => {
  let admin: { id: string; cookie: string };
  let reviewer: { id: string; cookie: string };
  let editor: { id: string; cookie: string };

  beforeAll(async () => {
    ({ pool, drop } = await createTestDb(`seher_admin_${process.pid}`));
    admin = await member("admin", "admin@seher.test");
    reviewer = await member("reviewer", "rev@seher.test");
    editor = await member("editor", "ed@seher.test");
  });
  afterAll(async () => {
    await drop?.();
  });

  it("locks an account after repeated wrong passwords and hides which emails exist", async () => {
    const { password } = await createStaff(pool, null, { email: "lock@seher.test", name: "L", role: "editor" });
    for (let i = 0; i < 4; i++) expect((await call("POST", "login", { body: { email: "lock@seher.test", password: "wrong-password!" } })).status).toBe(401);
    expect((await call("POST", "login", { body: { email: "lock@seher.test", password: "wrong-password!" } })).status).toBe(423);
    expect((await call("POST", "login", { body: { email: "lock@seher.test", password } })).status).toBe(423);
    expect((await call("POST", "login", { body: { email: "nobody@seher.test", password } })).status).toBe(401);
    const row = await pool.query("select password_hash from staff where email = 'lock@seher.test'");
    expect(row.rows[0].password_hash).toMatch(/^scrypt\$16384\$8\$1\$/);
  });

  it("rejects missing sessions, cross-origin writes, weak passwords and unknown actions", async () => {
    expect((await call("GET", "dashboard")).status).toBe(401);
    expect((await call("POST", "sync", { cookie: admin.cookie, origin: "https://evil.test" })).status).toBe(403);
    expect((await call("GET", "constructor", { cookie: admin.cookie })).status).toBe(404);
    expect((await call("POST", "password", { cookie: admin.cookie, body: { current: "x", next: "short" } })).status).toBe(422);
  });

  it("enforces roles", async () => {
    expect((await call("POST", "sync", { cookie: editor.cookie })).status).toBe(403);
    expect((await call("GET", "audit", { cookie: reviewer.cookie })).status).toBe(403);
    expect((await call("GET", "staff", { cookie: editor.cookie })).status).toBe(403);
  });

  it("syncs the registry, then approve → publish makes a text public, attributed to the reviewer", async () => {
    const sync = await (await call("POST", "sync", { cookie: admin.cookie })).json();
    expect(sync.added).toBe(registry().length);
    const again = await (await call("POST", "sync", { cookie: admin.cookie })).json();
    expect(again).toMatchObject({ added: 0, changed: 0, unchanged: registry().length });

    const key = "hadith:niyyah";
    const sum = registry().find((r) => r.key === key)!.checksum;
    expect((await call("POST", "transition", { cookie: editor.cookie, body: { key, action: "approve" } })).status).toBe(403);
    expect((await call("POST", "transition", { cookie: reviewer.cookie, body: { key, action: "publish" } })).status).toBe(409); // not yet verified
    expect(await (await call("POST", "transition", { cookie: reviewer.cookie, body: { key, action: "approve" } })).json()).toEqual({ ok: true, status: "verified" });
    expect(await (await call("POST", "transition", { cookie: reviewer.cookie, body: { key, action: "publish" } })).json()).toEqual({ ok: true, status: "published" });

    const status = await (await contentStatus(deps)).json();
    expect(status.published).toEqual({ [key]: sum });

    const item = await (await call("GET", "item", { cookie: editor.cookie, query: `?key=${key}` })).json();
    expect(item.item.reviews[0]).toMatchObject({ decision: "approve", reviewer: `reviewer rev@seher.test`, checksum: sum });
    expect(item.item.history.map((h: { to_status: string; actor: string }) => [h.to_status, h.actor]).slice(0, 2)).toEqual([
      ["published", "reviewer rev@seher.test"],
      ["verified", "reviewer rev@seher.test"],
    ]);
  });

  it("requires a note to send a text back, and lets an editor resubmit it", async () => {
    const key = "dua:rabbana-atina";
    expect((await call("POST", "transition", { cookie: reviewer.cookie, body: { key, action: "request_changes" } })).status).toBe(422);
    expect(await (await call("POST", "transition", { cookie: reviewer.cookie, body: { key, action: "request_changes", note: "Provjeriti transliteraciju." } })).json()).toEqual({ ok: true, status: "draft" });
    expect(await (await call("POST", "transition", { cookie: editor.cookie, body: { key, action: "resubmit" } })).json()).toEqual({ ok: true, status: "awaiting_verification" });
  });

  it("an approval never carries over to a changed text", async () => {
    const key = "dua:adam";
    await call("POST", "transition", { cookie: reviewer.cookie, body: { key, action: "approve" } });
    await call("POST", "transition", { cookie: reviewer.cookie, body: { key, action: "publish" } });
    // The text in the database changes (as a sync after a code edit would do): status falls back to review.
    await pool.query("update content_items set checksum = repeat('a', 64) where key = $1", [key]);
    expect((await pool.query("select status from content_items where key = $1", [key])).rows[0].status).toBe("awaiting_verification");
    await expect(pool.query("update content_items set status = 'published' where key = $1", [key])).rejects.toThrow(/no approving verification for this text/);
    // And the workflow refuses to act on a text that differs from the code until it is synced.
    expect(await (await call("POST", "transition", { cookie: reviewer.cookie, body: { key, action: "approve" } })).json()).toEqual({ error: "stale" });
    const resync = await (await call("POST", "sync", { cookie: admin.cookie })).json();
    expect(resync.changed).toBe(1);
  });

  it("keeps reviews and the audit log append-only", async () => {
    await expect(pool.query("update verifications set decision = 'approve'")).rejects.toThrow(/append-only/);
    await expect(pool.query("delete from audit_log")).rejects.toThrow(/append-only/);
    const log = await (await call("GET", "audit", { cookie: admin.cookie })).json();
    expect(log.entries.length).toBeGreaterThan(10);
    expect(log.entries.some((e: { actor: string | null }) => e.actor === "reviewer rev@seher.test")).toBe(true);
  });

  it("records an official date, rejects implausible ones, and publishes it to the app", async () => {
    const estimate = estimateFor("raghaib", "BA", 1449);
    const base = { eventId: "raghaib", country: "BA", hijriYear: 1449, status: "confirmed", authorityRef: "IZ BiH, Takvim 2027" };
    expect((await call("POST", "dates", { cookie: editor.cookie, body: { ...base, date: estimate } })).status).toBe(403);
    expect((await call("POST", "dates", { cookie: reviewer.cookie, body: { ...base, date: "2027-06-01" } })).status).toBe(422);
    expect((await call("POST", "dates", { cookie: reviewer.cookie, body: { ...base, date: estimate } })).status).toBe(200);
    const status = await (await contentStatus(deps)).json();
    expect(status.dates).toEqual([expect.objectContaining({ eventId: "raghaib", country: "BA", hijriYear: 1449, date: estimate, status: "confirmed", authorityRef: "IZ BiH, Takvim 2027" })]);
    expect((await call("POST", "dates-revert", { cookie: reviewer.cookie, body: { eventId: "raghaib", country: "BA", hijriYear: 1449 } })).status).toBe(200);
    expect((await (await contentStatus(deps)).json()).dates).toEqual([]);
  });

  it("lets an admin create, reset and disable staff; a disabled member is signed out", async () => {
    const res = await call("POST", "staff", { cookie: admin.cookie, body: { email: "Novi@Seher.test", name: "Novi Urednik", role: "editor" } });
    expect(res.status).toBe(201);
    const { id, password } = await res.json();
    expect((await call("POST", "staff", { cookie: admin.cookie, body: { email: "novi@seher.test", name: "Dupli", role: "editor" } })).status).toBe(409);
    const cookie = await signIn("novi@seher.test", password);
    expect((await call("GET", "me", { cookie })).status).toBe(200);
    expect((await call("POST", "staff-disable", { cookie: admin.cookie, body: { id: admin.id } })).status).toBe(422);
    expect((await call("POST", "staff-disable", { cookie: admin.cookie, body: { id } })).status).toBe(200);
    expect((await call("GET", "me", { cookie })).status).toBe(401);
    expect((await call("POST", "login", { body: { email: "novi@seher.test", password } })).status).toBe(401);
    const list = await (await call("GET", "staff", { cookie: admin.cookie })).json();
    expect(list.staff.find((s: { id: string }) => s.id === id)).toMatchObject({ disabled: true, role: "editor" });
    const audit = await pool.query("select after from audit_log where table_name = 'staff' and row_id = $1", [id]);
    expect(JSON.stringify(audit.rows)).not.toContain("scrypt$");
  });
});
