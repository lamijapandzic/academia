/**
 * Fetches and caches official prayer timetables:
 *  - Bosnia and Herzegovina: IZ BiH vaktija via api.vaktija.ba (yearly tables),
 *  - Türkiye: Diyanet İşleri Başkanlığı, namazvakitleri.diyanet.gov.tr (district page).
 * Sources are asked at most every few hours per city: results live in memory
 * and, when a database is configured, in `prayer_days`, which the notification
 * planner also reads. If a source is down, the last stored table is served.
 */
import type { Pool } from "pg";
import type { City } from "@/lib/domain/cities";
import { parseDiyanetPage, parseVaktijaYear, toPrayerMinutes, type OfficialDays, type OfficialTimes } from "@/lib/domain/official-times";
import { addDays, wallClock } from "@/lib/domain/time";

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

/** Re-ask the source after this long, even if the stored table covers the dates. */
export const REFRESH_AFTER_MS = 12 * 60 * 60 * 1000;
const MEMORY_TTL_MS = 3 * 60 * 60 * 1000;
/** A stored table is complete enough if it covers today and the next weeks. */
const REQUIRED_DAYS = 21;
const USER_AGENT = "Mozilla/5.0 (compatible; SeherPrayerTimes/0.1)";

const DB_SOURCE = { "vaktija.ba": "izbih", diyanet: "diyanet" } as const;

let sourceFetch: FetchLike = (url, init) => fetch(url, init);
/** Tests replace the network with fixtures. */
export function setSourceFetch(f: FetchLike | null) {
  sourceFetch = f ?? ((url, init) => fetch(url, init));
}

async function getText(fetchImpl: FetchLike, url: string, accept: string): Promise<string> {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 2500));
    try {
      const res = await fetchImpl(url, {
        headers: { Accept: accept, "User-Agent": USER_AGENT, "Accept-Language": "tr-TR,tr;q=0.9,bs;q=0.8" },
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });
      if (res.ok) return await res.text();
      await res.body?.cancel();
      last = new Error(`${url}: HTTP ${res.status}`);
      // vaktija.ba's host sleeps when idle and answers 503 while waking: retry once.
      if (res.status < 500) break;
    } catch (e) {
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error(String(last));
}

/** Downloads the official table for a city: this and next year (IZ BiH), or the district page (Diyanet). */
export async function fetchOfficial(city: City, now: Date, fetchImpl: FetchLike = sourceFetch): Promise<OfficialTimes> {
  const loc = city.official;
  let days: OfficialDays = {};
  if (loc.provider === "vaktija.ba") {
    const year = Number(wallClock(now, city.timeZone).date.slice(0, 4));
    const current = parseVaktijaYear(JSON.parse(await getText(fetchImpl, `https://api.vaktija.ba/vaktija/v1/${loc.id}/${year}`, "application/json")));
    if (current.locationId !== loc.id) throw new Error("vaktija.ba: location mismatch");
    days = current.days;
    try {
      const next = parseVaktijaYear(JSON.parse(await getText(fetchImpl, `https://api.vaktija.ba/vaktija/v1/${loc.id}/${year + 1}`, "application/json")));
      if (next.locationId === loc.id) days = { ...days, ...next.days };
    } catch {
      // Next year is a bonus (Ramadan planning in December); this year is what counts.
    }
  } else {
    days = parseDiyanetPage(await getText(fetchImpl, `https://namazvakitleri.diyanet.gov.tr/tr-TR/${loc.id}`, "text/html"));
  }
  return { provider: loc.provider, locationId: loc.id, fetchedAt: now.toISOString(), days };
}

function covers(t: OfficialTimes, today: string): boolean {
  for (let i = 0; i < REQUIRED_DAYS; i++) if (!toPrayerMinutes(t.days[addDays(today, i)])) return false;
  return true;
}

// ── Database cache (prayer_days) ─────────────────────────────────────────

type Db = Pick<Pool, "query">;

export async function loadStored(db: Db, city: City, from: string): Promise<OfficialTimes | null> {
  const { rows } = await db.query<{ date: string; times: string[]; fetched_at: Date }>(
    `select to_char(date, 'YYYY-MM-DD') as date,
            array[to_char(fajr, 'HH24:MI'), to_char(sunrise, 'HH24:MI'), to_char(dhuhr, 'HH24:MI'),
                  to_char(asr, 'HH24:MI'), to_char(maghrib, 'HH24:MI'), to_char(isha, 'HH24:MI')] as times,
            fetched_at
       from prayer_days where location_id = $1 and source = $2 and date >= $3 order by date`,
    [city.id, DB_SOURCE[city.official.provider], from],
  );
  if (!rows.length) return null;
  const fetchedAt = rows.reduce((a, r) => (r.fetched_at > a ? r.fetched_at : a), rows[0].fetched_at);
  return {
    provider: city.official.provider,
    locationId: city.official.id,
    fetchedAt: fetchedAt.toISOString(),
    days: Object.fromEntries(rows.map((r) => [r.date, r.times])),
  };
}

export async function store(db: Db, city: City, t: OfficialTimes, from: string): Promise<void> {
  const entries = Object.entries(t.days).filter(([d, v]) => d >= from && toPrayerMinutes(v));
  if (!entries.length) return;
  await db.query(
    `insert into prayer_days (location_id, date, source, fajr, sunrise, dhuhr, asr, maghrib, isha, fetched_at)
     select $1, d.date::date, $2::prayer_source, (d.t)[1]::time, (d.t)[2]::time, (d.t)[3]::time, (d.t)[4]::time, (d.t)[5]::time, (d.t)[6]::time, $3
       from jsonb_to_recordset($4::jsonb) as d(date text, t text[])
     on conflict (location_id, date, source) do update
       set fajr = excluded.fajr, sunrise = excluded.sunrise, dhuhr = excluded.dhuhr, asr = excluded.asr,
           maghrib = excluded.maghrib, isha = excluded.isha, fetched_at = excluded.fetched_at`,
    [city.id, DB_SOURCE[city.official.provider], new Date(t.fetchedAt), JSON.stringify(entries.map(([date, v]) => ({ date, t: v })))],
  );
}

// ── Cached access ────────────────────────────────────────────────────────

const memory = new Map<string, { at: number; value: OfficialTimes }>();
const inflight = new Map<string, Promise<OfficialTimes | null>>();
/** After a failed fetch the source is left alone for a few minutes. */
const failedAt = new Map<string, number>();
const FAILURE_BACKOFF_MS = 5 * 60 * 1000;

export function clearOfficialMemory() {
  memory.clear();
  inflight.clear();
  failedAt.clear();
}

export interface OfficialDeps {
  db?: Db | null;
  fetch?: FetchLike;
}

/**
 * The official table for a city, from memory, the database or the source (in
 * that order of preference while fresh). Returns null only if the source has
 * never been reachable for this city.
 */
export async function getOfficial(city: City, now: Date, deps: OfficialDeps = {}): Promise<OfficialTimes | null> {
  const today = wallClock(now, city.timeZone).date;
  const mem = memory.get(city.id);
  // Within the memory TTL the source is not asked again, even for a partial table.
  if (mem && now.getTime() - mem.at < MEMORY_TTL_MS && mem.value.days[today]) return mem.value;

  const pending = inflight.get(city.id);
  if (pending) return pending;
  const job = (async () => {
    const from = addDays(today, -7);
    let stored: OfficialTimes | null = null;
    if (deps.db) {
      try {
        stored = await loadStored(deps.db, city, from);
      } catch (e) {
        console.error("official times: database read failed", city.id, e);
      }
      if (stored && covers(stored, today) && now.getTime() - Date.parse(stored.fetchedAt) < REFRESH_AFTER_MS) {
        memory.set(city.id, { at: now.getTime(), value: stored });
        return stored;
      }
    }
    const failed = failedAt.get(city.id);
    if (failed !== undefined && now.getTime() - failed < FAILURE_BACKOFF_MS) return stored ?? mem?.value ?? null;
    try {
      const fresh = await fetchOfficial(city, now, deps.fetch);
      failedAt.delete(city.id);
      if (deps.db) {
        try {
          await store(deps.db, city, fresh, from);
        } catch (e) {
          console.error("official times: database write failed", city.id, e);
        }
      }
      const merged: OfficialTimes = { ...fresh, days: { ...(stored?.days ?? {}), ...fresh.days } };
      memory.set(city.id, { at: now.getTime(), value: merged });
      return merged;
    } catch (e) {
      failedAt.set(city.id, now.getTime());
      console.error("official times: source unavailable", city.id, e);
      return stored ?? mem?.value ?? null;
    }
  })();
  inflight.set(city.id, job);
  try {
    return await job;
  } finally {
    inflight.delete(city.id);
  }
}
