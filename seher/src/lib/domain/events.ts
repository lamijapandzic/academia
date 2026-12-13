/**
 * Islamic calendar events: rules + occurrence computation.
 * Dates are Umm al-Qura estimates unless a verified override exists in
 * `VERIFIED_DATES` (filled only through the admin verification workflow).
 */
import type { CountryCode } from "./cities";
import { fromHijri, toHijri, type HijriDate } from "./hijri";
import { addDays, diffDays, weekdayOf } from "./time";

export type EventId =
  | "hijri-new-year"
  | "ashura"
  | "raghaib"
  | "miraj"
  | "baraah"
  | "ramadan-start"
  | "laylat-al-qadr"
  | "eid-al-fitr"
  | "dhul-hijjah-ten"
  | "arafah"
  | "eid-al-adha"
  | "white-days";

export type EventCategory = "night" | "holiday" | "fasting" | "season" | "occasion";

export interface EventDef {
  id: EventId;
  category: EventCategory;
  /** A night event starts at maghrib of the evening BEFORE the hijri day. */
  night?: boolean;
  lengthDays: number;
  /** Hijri anchor; raghaib is computed (night before the first Friday of Rajab). */
  hijri?: { month: number; day: number };
}

export const EVENTS: EventDef[] = [
  { id: "hijri-new-year", category: "occasion", lengthDays: 1, hijri: { month: 1, day: 1 } },
  { id: "ashura", category: "fasting", lengthDays: 1, hijri: { month: 1, day: 10 } },
  { id: "raghaib", category: "night", night: true, lengthDays: 1 },
  { id: "miraj", category: "night", night: true, lengthDays: 1, hijri: { month: 7, day: 27 } },
  { id: "baraah", category: "night", night: true, lengthDays: 1, hijri: { month: 8, day: 15 } },
  { id: "ramadan-start", category: "season", lengthDays: 1, hijri: { month: 9, day: 1 } },
  { id: "laylat-al-qadr", category: "night", night: true, lengthDays: 1, hijri: { month: 9, day: 27 } },
  { id: "eid-al-fitr", category: "holiday", lengthDays: 3, hijri: { month: 10, day: 1 } },
  { id: "dhul-hijjah-ten", category: "season", lengthDays: 10, hijri: { month: 12, day: 1 } },
  { id: "arafah", category: "fasting", lengthDays: 1, hijri: { month: 12, day: 9 } },
  { id: "eid-al-adha", category: "holiday", lengthDays: 4, hijri: { month: 12, day: 10 } },
  { id: "white-days", category: "fasting", lengthDays: 3 },
];

export type DateStatus = "estimated" | "announced" | "confirmed";

export interface VerifiedDate {
  eventId: EventId;
  country: CountryCode;
  hijriYear: number;
  /** Gregorian date of the (first) day, or of the evening for night events. */
  date: string;
  status: Exclude<DateStatus, "estimated">;
  authorityRef: string;
  verifiedBy: string;
  verifiedAt: string;
}

/** Built-in confirmed dates (none). Reviewed dates come from the database at runtime. */
export const VERIFIED_DATES: VerifiedDate[] = [];

export interface Occurrence {
  eventId: EventId;
  country: CountryCode;
  hijriYear: number;
  hijri: HijriDate;
  /** First civil date (for night events: the evening on which the night begins). */
  start: string;
  /** Last civil date, inclusive. */
  end: string;
  night: boolean;
  status: DateStatus;
  authorityRef?: string;
}

export function eventDef(id: string): EventDef | undefined {
  return EVENTS.find((e) => e.id === id);
}

function raghaibHijriDay(year: number): number {
  // First Friday (weekday 5) of Rajab; the night is the evening before it.
  const first = fromHijri({ year, month: 7, day: 1 });
  const offset = (5 - weekdayOf(first) + 7) % 7;
  return 1 + offset;
}

function build(def: EventDef, hijri: HijriDate, country: CountryCode, dayDate: string, overrides: VerifiedDate[]): Occurrence {
  const start = def.night ? addDays(dayDate, -1) : dayDate;
  const override = overrides.find(
    (v) => v.eventId === def.id && v.country === country && v.hijriYear === hijri.year,
  );
  const s = override?.date ?? start;
  return {
    eventId: def.id,
    country,
    hijriYear: hijri.year,
    hijri,
    start: s,
    end: addDays(s, def.lengthDays - 1),
    night: Boolean(def.night),
    status: override?.status ?? "estimated",
    authorityRef: override?.authorityRef,
  };
}

/** All occurrences in a Hijri year, white days once per month. Sorted by date. */
export function occurrencesForHijriYear(
  year: number,
  country: CountryCode,
  overrides: VerifiedDate[] = VERIFIED_DATES,
): Occurrence[] {
  const out: Occurrence[] = [];
  for (const def of EVENTS) {
    if (def.id === "white-days") {
      for (let m = 1; m <= 12; m++) {
        const h = { year, month: m, day: 13 };
        out.push(build(def, h, country, fromHijri(h), overrides));
      }
      continue;
    }
    const h = def.hijri ?? { month: 7, day: raghaibHijriDay(year) };
    const hd = { year, month: h.month, day: h.day };
    out.push(build(def, hd, country, fromHijri(hd), overrides));
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** Occurrences whose end is on/after `from`, within `horizonDays`. */
export function upcomingOccurrences(
  from: string,
  country: CountryCode,
  horizonDays = 400,
  opts: { includeWhiteDays?: boolean; overrides?: VerifiedDate[] } = {},
): Occurrence[] {
  const startYear = toHijri(from).year;
  const list = [startYear - 1, startYear, startYear + 1, startYear + 2].flatMap((y) =>
    occurrencesForHijriYear(y, country, opts.overrides ?? VERIFIED_DATES),
  );
  return list.filter(
    (o) =>
      o.end >= from &&
      diffDays(from, o.start) <= horizonDays &&
      (opts.includeWhiteDays || o.eventId !== "white-days"),
  );
}

/** Occurrences touching a civil date (for calendar cells). */
export function occurrencesOn(date: string, country: CountryCode, overrides: VerifiedDate[] = VERIFIED_DATES): Occurrence[] {
  const y = toHijri(date).year;
  return [y - 1, y, y + 1]
    .flatMap((yr) => occurrencesForHijriYear(yr, country, overrides))
    .filter((o) => o.start <= date && date <= o.end);
}

/** Monday or Thursday: Sunnah voluntary fasting days. */
export function isMonThu(date: string): boolean {
  const w = weekdayOf(date);
  return w === 1 || w === 4;
}

export function isWhiteDay(date: string): boolean {
  const d = toHijri(date).day;
  return d >= 13 && d <= 15;
}
