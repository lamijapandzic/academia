/**
 * Official prayer timetables: IZ BiH vaktija (published by vaktija.ba from the
 * Islamic Community's takvim) and Diyanet İşleri Başkanlığı's namaz vakitleri.
 * Nothing here calculates a time: parsers turn the published tables into
 * minutes after local midnight, exactly as published (DST already applied by
 * the source).
 */
import { z } from "zod";
import { PRAYER_KEYS, type PrayerMinutes } from "./prayer-calc";
import { toISODate } from "./time";

export type OfficialProvider = "vaktija.ba" | "diyanet";

/** Where a city's official timetable comes from. */
export type OfficialLocation = { provider: "vaktija.ba"; id: number } | { provider: "diyanet"; id: number };

/** ISO date → six "HH:MM" strings (fajr, sunrise, dhuhr, asr, maghrib, isha). */
export type OfficialDays = Record<string, string[]>;

export interface OfficialTimes {
  provider: OfficialProvider;
  locationId: number;
  /** When the server last fetched the table from the source (ISO instant). */
  fetchedAt: string;
  days: OfficialDays;
}

const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;

export function parseHHMM(s: string): number | null {
  const m = HHMM.exec(s.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Six published times, valid only if they are well-formed and in order. */
export function toPrayerMinutes(times: readonly string[] | undefined): PrayerMinutes | null {
  if (!times || times.length !== 6) return null;
  const mins = times.map(parseHHMM);
  if (mins.some((m) => m == null)) return null;
  for (let i = 1; i < 6; i++) if (mins[i]! <= mins[i - 1]!) return null;
  return Object.fromEntries(PRAYER_KEYS.map((k, i) => [k, mins[i]!])) as PrayerMinutes;
}

function normalized(times: string[]): string[] {
  return times.map((t) => {
    const m = parseHHMM(t)!;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  });
}

// ── vaktija.ba ───────────────────────────────────────────────────────────

const vaktijaYearSchema = z.object({
  id: z.number().int(),
  godina: z.number().int(),
  mjesec: z.array(z.object({ dan: z.array(z.object({ vakat: z.array(z.string()) })) })).length(12),
});

/** `GET https://api.vaktija.ba/vaktija/v1/{id}/{year}` → days. Throws on an unexpected shape. */
export function parseVaktijaYear(json: unknown): { locationId: number; days: OfficialDays } {
  const data = vaktijaYearSchema.parse(json);
  const days: OfficialDays = {};
  data.mjesec.forEach((m, mi) => {
    m.dan.forEach((d, di) => {
      if (!toPrayerMinutes(d.vakat)) throw new Error(`vaktija.ba: invalid times on ${data.godina}-${mi + 1}-${di + 1}`);
      days[toISODate(data.godina, mi + 1, di + 1)] = normalized(d.vakat);
    });
  });
  if (Object.keys(days).length < 365) throw new Error("vaktija.ba: incomplete year");
  return { locationId: data.id, days };
}

// ── Diyanet ──────────────────────────────────────────────────────────────

const TR_MONTHS = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function cellText(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
}

/**
 * The district page of namazvakitleri.diyanet.gov.tr (weekly, monthly and
 * yearly tables) → days. Throws when no valid row is found, so a changed page
 * layout is reported instead of silently producing nothing.
 */
export function parseDiyanetPage(html: string): OfficialDays {
  const days: OfficialDays = {};
  for (const row of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => cellText(c[1]));
    if (cells.length !== 8) continue;
    const d = /^(\d{1,2}) (\S+) (\d{4})\b/.exec(cells[0]);
    if (!d) continue;
    const month = TR_MONTHS.indexOf(d[2].toLocaleLowerCase("tr"));
    if (month < 0) continue;
    const times = cells.slice(2);
    if (!toPrayerMinutes(times)) throw new Error(`diyanet: invalid times on ${cells[0]}`);
    days[toISODate(Number(d[3]), month + 1, Number(d[1]))] = normalized(times);
  }
  if (Object.keys(days).length === 0) throw new Error("diyanet: no prayer-time rows found");
  return days;
}

/** Official minutes for a date, if the table has it. */
export function officialMinutes(official: OfficialTimes | null | undefined, date: string): PrayerMinutes | null {
  return official ? toPrayerMinutes(official.days[date]) : null;
}

/** Keeps the days from `from` on, so stored tables do not grow forever. */
export function pruneDays(days: OfficialDays, from: string): OfficialDays {
  return Object.fromEntries(Object.entries(days).filter(([d]) => d >= from));
}

export const OFFICIAL_SOURCE_URL: Record<OfficialProvider, string> = {
  "vaktija.ba": "https://vaktija.ba",
  diyanet: "https://namazvakitleri.diyanet.gov.tr",
};

export const officialTimesSchema = z.object({
  provider: z.enum(["vaktija.ba", "diyanet"]),
  locationId: z.number().int(),
  fetchedAt: z.string(),
  days: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.array(z.string().regex(HHMM)).length(6)),
});
