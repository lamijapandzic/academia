/** GET /api/vakat?city=<id>: the official prayer timetable for one of the app's cities. */
import { z } from "zod";
import { CITIES, cityById } from "@/lib/domain/cities";
import { pruneDays } from "@/lib/domain/official-times";
import { addDays, wallClock } from "@/lib/domain/time";
import type { ApiDeps } from "./api";
import { clientKey, createLimiter, error, isCrossOrigin } from "./http";
import { getOfficial, type FetchLike } from "./official-times";

const querySchema = z.object({ city: z.enum(CITIES.map((c) => c.id) as [string, ...string[]]) });
const limit = createLimiter(120, 60 * 1000);

export async function vakat(req: Request, deps: ApiDeps & { fetch?: FetchLike }): Promise<Response> {
  if (isCrossOrigin(req)) return error(403, "cross_origin");
  if (!limit(clientKey(req))) return error(429, "rate_limited");
  const parsed = querySchema.safeParse({ city: new URL(req.url).searchParams.get("city") });
  if (!parsed.success) return error(422, "invalid");
  const city = cityById(parsed.data.city)!;
  const now = deps.now();
  const db = deps.config().databaseUrl ? deps.pool() : null;
  const official = await getOfficial(city, now, { db, fetch: deps.fetch });
  if (!official) return error(503, "official_unavailable");
  const from = addDays(wallClock(now, city.timeZone).date, -7);
  return Response.json(
    { cityId: city.id, ...official, days: pruneDays(official.days, from) },
    {
      headers: {
        // Shared caches (the CDN) keep it for hours; the source is asked at most every 12 h anyway.
        "Cache-Control": "public, max-age=1800, s-maxage=10800, stale-while-revalidate=86400",
      },
    },
  );
}
