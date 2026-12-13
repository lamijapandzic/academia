/**
 * Hijri dates computed with the Umm al-Qura calendar shipped in ICU.
 * These are ESTIMATES: the Islamic Community in BiH and Diyanet publish their
 * own calendars, which can differ by a day. Callers must label them as such
 * unless a verified override exists (see `calendar.ts`).
 */
import { addDays, diffDays, parseISODate, toISODate } from "./time";

export interface HijriDate {
  year: number;
  month: number; // 1 = Muharram … 12 = Dhu al-Hijjah
  day: number;
}

const fmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
  timeZone: "UTC",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

const cache = new Map<string, HijriDate>();

/** Hijri date of the civil day `date` (ISO). */
export function toHijri(date: string): HijriDate {
  const hit = cache.get(date);
  if (hit) return hit;
  const { year, month, day } = parseISODate(date);
  const parts = fmt.formatToParts(new Date(Date.UTC(year, month - 1, day, 12)));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const result = { year: get("year"), month: get("month"), day: get("day") };
  cache.set(date, result);
  return result;
}

function compare(a: HijriDate, b: HijriDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

/** Civil (Gregorian) ISO date on which the given Hijri date falls. */
export function fromHijri(h: HijriDate): string {
  // Arithmetic first guess (mean Hijri year = 354.367 days; 1 Muharram 1 AH ≈ 622-07-16),
  // then walk using the ICU calendar until the dates agree.
  let date = addDays("0622-07-16", Math.round((h.year - 1) * 354.36707 + (h.month - 1) * 29.530588 + (h.day - 1)));
  for (let i = 0; i < 40; i++) {
    const cur = toHijri(date);
    if (compare(cur, h) === 0) return date;
    const step = Math.round((h.year - cur.year) * 354.36707 + (h.month - cur.month) * 29.530588 + (h.day - cur.day));
    if (step === 0) break;
    date = addDays(date, step);
  }
  throw new RangeError(`Hijri date ${h.year}-${h.month}-${h.day} does not exist`);
}

/** Number of days in a Hijri month (29 or 30). */
export function hijriMonthLength(year: number, month: number): number {
  const start = fromHijri({ year, month, day: 1 });
  const next = month === 12 ? { year: year + 1, month: 1, day: 1 } : { year, month: month + 1, day: 1 };
  return diffDays(start, fromHijri(next));
}

export function isoFromParts(year: number, month: number, day: number): string {
  return toISODate(year, month, day);
}
