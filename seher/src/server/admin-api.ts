import { z } from "zod";
import {
  changePassword,
  createStaff,
  hasRole,
  listStaff,
  login,
  logout,
  resetPassword,
  sessionUser,
  setDisabled,
  SESSION_COOKIE,
  SESSION_HOURS,
  type Role,
  type StaffUser,
} from "./auth";
import { auditLog, dashboard, dateSchema, getContent, listContent, listDates, publishedMap, recordDate, revertDate, revertSchema, syncRegistry, transition, transitionSchema } from "./content-admin";
import type { ApiDeps } from "./api";
import { clientKey, createLimiter, error, isCrossOrigin, json, readJson } from "./http";
import { loadOverrides } from "./scheduler";

/** Admin panel API. Every route but login needs a staff session cookie. */

const loginLimit = createLimiter(10, 15 * 60_000);
const adminWriteLimit = createLimiter(120, 60_000);

function cookieValue(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

function isHttps(req: Request) {
  return (req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "")) === "https";
}

function sessionCookie(req: Request, token: string, maxAge: number) {
  return [`${SESSION_COOKIE}=${token}`, "Path=/", "HttpOnly", "SameSite=Strict", `Max-Age=${maxAge}`, ...(isHttps(req) ? ["Secure"] : [])].join("; ");
}

function withCookie(res: Response, cookie: string) {
  res.headers.append("Set-Cookie", cookie);
  return res;
}

const noDb = (deps: ApiDeps) => !deps.config().databaseUrl;

async function requireUser(req: Request, deps: ApiDeps, min: Role = "editor"): Promise<StaffUser | Response> {
  const user = await sessionUser(deps.pool(), cookieValue(req, SESSION_COOKIE));
  if (!user) return error(401, "unauthenticated");
  if (user.mustChangePassword && !new URL(req.url).pathname.endsWith("/password") && !new URL(req.url).pathname.endsWith("/me") && !new URL(req.url).pathname.endsWith("/logout")) {
    return error(403, "password_change_required");
  }
  if (!hasRole(user, min)) return error(403, "forbidden");
  return user;
}

type Handler = (req: Request, deps: ApiDeps) => Promise<Response>;

const loginSchema = z.object({ email: z.string().trim().max(200), password: z.string().max(200) });
const passwordSchema = z.object({ current: z.string().max(200), next: z.string().max(200) });
const staffSchema = z.object({ email: z.string().trim().toLowerCase().email().max(200), name: z.string().trim().min(2).max(80), role: z.enum(["editor", "reviewer", "admin"]) });
const staffIdSchema = z.object({ id: z.string().uuid(), disabled: z.boolean().optional() });

const GET: Record<string, Handler> = {
  async me(req, deps) {
    const u = await requireUser(req, deps);
    return u instanceof Response ? u : json({ user: u });
  },
  async dashboard(req, deps) {
    const u = await requireUser(req, deps);
    return u instanceof Response ? u : json(await dashboard(deps.pool()));
  },
  async content(req, deps) {
    const u = await requireUser(req, deps);
    if (u instanceof Response) return u;
    const p = new URL(req.url).searchParams;
    return json({ items: await listContent(deps.pool(), { kind: p.get("kind") ?? undefined, status: p.get("status") ?? undefined, q: p.get("q")?.slice(0, 100) ?? undefined }) });
  },
  async item(req, deps) {
    const u = await requireUser(req, deps);
    if (u instanceof Response) return u;
    const key = new URL(req.url).searchParams.get("key") ?? "";
    if (!/^[a-z_]+:[a-z0-9-]+$/.test(key)) return error(422, "invalid_key");
    const item = await getContent(deps.pool(), key);
    return item ? json({ item }) : error(404, "not_found");
  },
  async dates(req, deps) {
    const u = await requireUser(req, deps);
    return u instanceof Response ? u : json({ dates: await listDates(deps.pool()) });
  },
  async audit(req, deps) {
    const u = await requireUser(req, deps, "admin");
    if (u instanceof Response) return u;
    const before = Number(new URL(req.url).searchParams.get("before"));
    return json({ entries: await auditLog(deps.pool(), Number.isInteger(before) && before > 0 ? before : null) });
  },
  async staff(req, deps) {
    const u = await requireUser(req, deps, "admin");
    return u instanceof Response ? u : json({ staff: await listStaff(deps.pool()) });
  },
};

const POST: Record<string, Handler> = {
  async login(req, deps) {
    if (!loginLimit(clientKey(req))) return error(429, "rate_limited");
    const body = await readJson(req, loginSchema);
    if (!body.ok) return body.res;
    const r = await login(deps.pool(), body.data.email, body.data.password);
    if (!r.ok) return error(r.reason === "locked" ? 423 : 401, r.reason);
    return withCookie(json({ user: r.user }), sessionCookie(req, r.token, SESSION_HOURS * 3600));
  },
  async logout(req, deps) {
    await logout(deps.pool(), cookieValue(req, SESSION_COOKIE));
    return withCookie(json({ ok: true }), sessionCookie(req, "", 0));
  },
  async password(req, deps) {
    const u = await requireUser(req, deps);
    if (u instanceof Response) return u;
    if (!loginLimit(`pw:${u.id}`)) return error(429, "rate_limited");
    const body = await readJson(req, passwordSchema);
    if (!body.ok) return body.res;
    const r = await changePassword(deps.pool(), u, body.data.current, body.data.next, cookieValue(req, SESSION_COOKIE)!);
    return r === "ok" ? json({ ok: true }) : error(r === "wrong_password" ? 401 : 422, r);
  },
  async transition(req, deps) {
    const u = await requireUser(req, deps);
    if (u instanceof Response) return u;
    const body = await readJson(req, transitionSchema);
    if (!body.ok) return body.res;
    const r = await transition(deps.pool(), u, body.data);
    if (r.ok) return json(r);
    return error({ forbidden: 403, not_found: 404, invalid_state: 409, stale: 409, note_required: 422 }[r.error], r.error);
  },
  async sync(req, deps) {
    const u = await requireUser(req, deps, "admin");
    return u instanceof Response ? u : json(await syncRegistry(deps.pool(), u.id));
  },
  async dates(req, deps) {
    const u = await requireUser(req, deps, "reviewer");
    if (u instanceof Response) return u;
    const body = await readJson(req, dateSchema);
    if (!body.ok) return body.res;
    const r = await recordDate(deps.pool(), u, body.data);
    return r.ok ? json(r) : error(r.error === "forbidden" ? 403 : 422, r.error);
  },
  async "dates-revert"(req, deps) {
    const u = await requireUser(req, deps, "reviewer");
    if (u instanceof Response) return u;
    const body = await readJson(req, revertSchema);
    if (!body.ok) return body.res;
    return json(await revertDate(deps.pool(), u, body.data));
  },
  async staff(req, deps) {
    const u = await requireUser(req, deps, "admin");
    if (u instanceof Response) return u;
    const body = await readJson(req, staffSchema);
    if (!body.ok) return body.res;
    try {
      return json(await createStaff(deps.pool(), u.id, body.data), 201);
    } catch (e) {
      if ((e as { code?: string }).code === "23505") return error(409, "email_taken");
      throw e;
    }
  },
  async "staff-disable"(req, deps) {
    const u = await requireUser(req, deps, "admin");
    if (u instanceof Response) return u;
    const body = await readJson(req, staffIdSchema);
    if (!body.ok) return body.res;
    if (body.data.id === u.id) return error(422, "cannot_disable_self");
    await setDisabled(deps.pool(), u.id, body.data.id, body.data.disabled ?? true);
    return json({ ok: true });
  },
  async "staff-reset"(req, deps) {
    const u = await requireUser(req, deps, "admin");
    if (u instanceof Response) return u;
    const body = await readJson(req, staffIdSchema);
    if (!body.ok) return body.res;
    return json({ password: await resetPassword(deps.pool(), u.id, body.data.id) });
  },
};

export async function adminRoute(method: "GET" | "POST", action: string, req: Request, deps: ApiDeps): Promise<Response> {
  if (noDb(deps)) return error(503, "admin_unavailable");
  const handler = (method === "GET" ? GET : POST)[action];
  if (!handler || !Object.hasOwn(method === "GET" ? GET : POST, action)) return error(404, "not_found");
  if (method === "POST") {
    if (isCrossOrigin(req)) return error(403, "cross_origin");
    if (action !== "login" && !adminWriteLimit(clientKey(req))) return error(429, "rate_limited");
  }
  const res = await handler(req, deps);
  res.headers.set("Cache-Control", "no-store");
  return res;
}

/** Public: which texts are published (key → checksum) and which dates are official. */
export async function contentStatus(deps: ApiDeps): Promise<Response> {
  if (noDb(deps)) return error(503, "unavailable");
  const pool = deps.pool();
  const [published, dates] = await Promise.all([publishedMap(pool), loadOverrides(pool)]);
  return Response.json(
    { published, dates: dates.map(({ verifiedBy: _v, ...d }) => ({ ...d, verifiedBy: "reviewer" })) },
    { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=600" } },
  );
}
