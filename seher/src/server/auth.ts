import { createHash, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";
import type { Pool, PoolClient } from "pg";

/** Staff authentication for the admin panel: scrypt hashes, server-side sessions, lockout. */

export type Role = "editor" | "reviewer" | "admin";
const RANK: Record<Role, number> = { editor: 1, reviewer: 2, admin: 3 };
export const hasRole = (user: { role: Role }, min: Role) => RANK[user.role] >= RANK[min];

export interface StaffUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
}

export const SESSION_COOKIE = "seher_admin";
export const SESSION_HOURS = 12;
export const MAX_FAILED = 5;
export const LOCK_MINUTES = 15;
export const MIN_PASSWORD = 12;

const PARAMS = { N: 16384, r: 8, p: 1 } as const;

function scryptAsync(pw: string, salt: Buffer, keylen: number, opts: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => scrypt(pw, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))));
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(password.normalize("NFKC"), salt, 32, { ...PARAMS, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${PARAMS.N}$${PARAMS.r}$${PARAMS.p}$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  if (![N, r, p].every(Number.isInteger) || N > 1 << 20) return false;
  const expected = Buffer.from(parts[5], "base64url");
  const key = await scryptAsync(password.normalize("NFKC"), Buffer.from(parts[4], "base64url"), expected.length, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

let dummy: Promise<string> | null = null;
/** Spend the same time on unknown accounts, so timing does not reveal which emails exist. */
const dummyHash = () => (dummy ??= hashPassword(randomBytes(16).toString("hex")));

export function passwordProblem(pw: string): "too_short" | "too_long" | null {
  if (pw.length < MIN_PASSWORD) return "too_short";
  if (pw.length > 200) return "too_long";
  return null;
}

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Runs `fn` in a transaction whose writes are attributed to `actorId` in the audit log. */
export async function withActor<T>(pool: Pool, actorId: string, fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('app.actor', $1, true)", [actorId]);
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query("rollback").catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

interface StaffRow {
  user_id: string;
  email: string;
  display_name: string;
  role: Role;
  must_change_password: boolean;
}
const toUser = (r: StaffRow): StaffUser => ({ id: r.user_id, email: r.email, name: r.display_name, role: r.role, mustChangePassword: r.must_change_password });

export type LoginResult = { ok: true; token: string; user: StaffUser } | { ok: false; reason: "invalid" | "locked" };

export async function login(pool: Pool, email: string, password: string): Promise<LoginResult> {
  const { rows } = await pool.query<StaffRow & { password_hash: string; locked: boolean; disabled: boolean }>(
    `select user_id, email, display_name, role, must_change_password, password_hash,
            coalesce(locked_until > now(), false) as locked, disabled_at is not null as disabled
       from staff where email = lower($1)`,
    [email.trim()],
  );
  const s = rows[0];
  if (!s || s.disabled) {
    await verifyPassword(password, await dummyHash());
    return { ok: false, reason: "invalid" };
  }
  if (s.locked) return { ok: false, reason: "locked" };
  if (!(await verifyPassword(password, s.password_hash))) {
    const { rows: r } = await pool.query<{ locked: boolean }>(
      `update staff set failed_logins = case when failed_logins + 1 >= $2 then 0 else failed_logins + 1 end,
                        locked_until = case when failed_logins + 1 >= $2 then now() + make_interval(mins => $3) else locked_until end
        where user_id = $1 returning coalesce(locked_until > now(), false) as locked`,
      [s.user_id, MAX_FAILED, LOCK_MINUTES],
    );
    return { ok: false, reason: r[0]?.locked ? "locked" : "invalid" };
  }
  await pool.query("update staff set failed_logins = 0, locked_until = null where user_id = $1", [s.user_id]);
  await pool.query("delete from staff_sessions where user_id = $1 and expires_at < now()", [s.user_id]);
  const token = randomBytes(32).toString("base64url");
  await pool.query("insert into staff_sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(hours => $3))", [hashToken(token), s.user_id, SESSION_HOURS]);
  return { ok: true, token, user: toUser(s) };
}

export async function sessionUser(pool: Pool, token: string | null | undefined): Promise<StaffUser | null> {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const { rows } = await pool.query<StaffRow>(
    `update staff_sessions ss set last_seen_at = now()
       from staff s
      where ss.token_hash = $1 and ss.expires_at > now() and s.user_id = ss.user_id and s.disabled_at is null
      returning s.user_id, s.email, s.display_name, s.role, s.must_change_password`,
    [hashToken(token)],
  );
  return rows[0] ? toUser(rows[0]) : null;
}

export async function logout(pool: Pool, token: string | null | undefined): Promise<void> {
  if (token) await pool.query("delete from staff_sessions where token_hash = $1", [hashToken(token)]);
}

export async function changePassword(pool: Pool, user: StaffUser, current: string, next: string, keepToken: string): Promise<"ok" | "wrong_password" | "too_short" | "too_long" | "same"> {
  const problem = passwordProblem(next);
  if (problem) return problem;
  if (current === next) return "same";
  const { rows } = await pool.query<{ password_hash: string }>("select password_hash from staff where user_id = $1", [user.id]);
  if (!rows[0] || !(await verifyPassword(current, rows[0].password_hash))) return "wrong_password";
  const hash = await hashPassword(next);
  await withActor(pool, user.id, async (c) => {
    await c.query("update staff set password_hash = $2, must_change_password = false where user_id = $1", [user.id, hash]);
    // Sign out every other session.
    await c.query("delete from staff_sessions where user_id = $1 and token_hash <> $2", [user.id, hashToken(keepToken)]);
  });
  return "ok";
}

/** Creates an account with a one-time password the new member must change at first login. */
export async function createStaff(pool: Pool, actorId: string | null, input: { email: string; name: string; role: Role }): Promise<{ id: string; password: string }> {
  const password = randomBytes(12).toString("base64url");
  const hash = await hashPassword(password);
  const run = async (c: Pick<PoolClient, "query">) => {
    const { rows } = await c.query<{ user_id: string }>(
      "insert into staff (email, display_name, role, password_hash) values (lower($1), $2, $3, $4) returning user_id",
      [input.email.trim(), input.name.trim(), input.role, hash],
    );
    return { id: rows[0].user_id, password };
  };
  return actorId ? withActor(pool, actorId, run) : run(pool);
}

export async function setDisabled(pool: Pool, actorId: string, userId: string, disabled: boolean): Promise<void> {
  await withActor(pool, actorId, async (c) => {
    await c.query("update staff set disabled_at = case when $2 then now() else null end where user_id = $1", [userId, disabled]);
    if (disabled) await c.query("delete from staff_sessions where user_id = $1", [userId]);
  });
}

export async function resetPassword(pool: Pool, actorId: string, userId: string): Promise<string> {
  const password = randomBytes(12).toString("base64url");
  const hash = await hashPassword(password);
  await withActor(pool, actorId, async (c) => {
    await c.query("update staff set password_hash = $2, must_change_password = true, failed_logins = 0, locked_until = null where user_id = $1", [userId, hash]);
    await c.query("delete from staff_sessions where user_id = $1", [userId]);
  });
  return password;
}

export async function listStaff(pool: Pool) {
  const { rows } = await pool.query<{ id: string; email: string; name: string; role: Role; disabled: boolean; locked: boolean; created_at: Date; last_seen: Date | null }>(
    `select s.user_id as id, s.email, s.display_name as name, s.role, s.disabled_at is not null as disabled,
            coalesce(s.locked_until > now(), false) as locked, s.created_at,
            (select max(last_seen_at) from staff_sessions ss where ss.user_id = s.user_id) as last_seen
       from staff s order by s.created_at`,
  );
  return rows;
}
