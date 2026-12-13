import type { z } from "zod";

/** Browser-facing routes accept only same-origin requests (CSRF defence). */
export function isCrossOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return req.method !== "GET" && req.method !== "HEAD";
  try {
    return new URL(origin).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host);
  } catch {
    return true;
  }
}

/** Fixed-window limiter per key. In-memory: per server instance (documented limit). */
export function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (key: string, now = Date.now()): boolean => {
    const h = hits.get(key);
    if (!h || h.reset <= now) {
      if (hits.size > 10000) hits.clear();
      hits.set(key, { n: 1, reset: now + windowMs });
      return true;
    }
    h.n++;
    return h.n <= max;
  };
}

export function clientKey(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function error(status: number, code: string): Response {
  return json({ error: code }, status);
}

export async function readJson<T>(req: Request, schema: z.ZodType<T>, maxBytes = 16 * 1024): Promise<{ ok: true; data: T } | { ok: false; res: Response }> {
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > maxBytes) return { ok: false, res: error(413, "too_large") };
  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, res: error(400, "bad_body") };
  }
  if (text.length > maxBytes) return { ok: false, res: error(413, "too_large") };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, res: error(400, "bad_json") };
  }
  const parsed = schema.safeParse(raw);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, res: error(422, "invalid") };
}

export function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : null;
}
