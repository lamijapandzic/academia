/**
 * Sliding-window rate limiter kept in memory per server instance. The map is
 * bounded so a flood of distinct keys can't exhaust memory. For multi-instance
 * deployments put a shared limiter (e.g. at the edge) in front as well — see
 * docs/DEPLOYMENT.md.
 */
export interface Limiter {
  check(key: string, now?: number): { ok: true } | { ok: false; retryAfterSeconds: number };
  size(): number;
}

export function createLimiter({ windowMs, max, maxKeys = 10_000 }: { windowMs: number; max: number; maxKeys?: number }): Limiter {
  const hits = new Map<string, number[]>();
  return {
    check(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((recent[0]! + windowMs - now) / 1000)) };
      }
      recent.push(now);
      hits.delete(key);
      hits.set(key, recent);
      if (hits.size > maxKeys) {
        for (const [k, v] of hits) {
          if (hits.size <= maxKeys) break;
          if (!v.length || now - v[v.length - 1]! >= windowMs || hits.size > maxKeys) hits.delete(k);
        }
      }
      return { ok: true };
    },
    size: () => hits.size,
  };
}

/** Best-effort client identifier: the first X-Forwarded-For hop set by the platform's proxy. */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "local";
}

/** Rejects browser requests coming from another site (CSRF defence for JSON routes). */
export function isCrossOrigin(headers: Headers, ownOrigin: string): boolean {
  const origin = headers.get("origin");
  if (origin) return origin !== ownOrigin;
  const site = headers.get("sec-fetch-site");
  return site === "cross-site";
}
