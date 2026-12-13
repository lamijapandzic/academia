/** Ramadan phase for a civil date, honouring officially recorded start/end dates. */
import type { CountryCode } from "./cities";
import { occurrencesForHijriYear, type DateStatus, type VerifiedDate, VERIFIED_DATES } from "./events";
import { toHijri } from "./hijri";
import { addDays, diffDays } from "./time";

export interface RamadanSpan {
  hijriYear: number;
  /** First fasting day. */
  start: string;
  /** Last fasting day (the day before Eid al-Fitr). */
  end: string;
  days: number;
  startStatus: DateStatus;
  endStatus: DateStatus;
}

export type RamadanInfo =
  | { phase: "before"; span: RamadanSpan; daysUntil: number }
  | { phase: "during"; span: RamadanSpan; day: number; lastTen: boolean };

export function ramadanSpan(hijriYear: number, country: CountryCode, overrides: VerifiedDate[] = VERIFIED_DATES): RamadanSpan {
  const occ = occurrencesForHijriYear(hijriYear, country, overrides);
  const start = occ.find((o) => o.eventId === "ramadan-start")!;
  const eid = occ.find((o) => o.eventId === "eid-al-fitr")!;
  const end = addDays(eid.start, -1);
  return { hijriYear, start: start.start, end, days: diffDays(start.start, end) + 1, startStatus: start.status, endStatus: eid.status };
}

export function ramadanInfo(date: string, country: CountryCode, overrides: VerifiedDate[] = VERIFIED_DATES): RamadanInfo {
  const hy = toHijri(date).year;
  for (const y of [hy - 1, hy, hy + 1]) {
    const span = ramadanSpan(y, country, overrides);
    if (date > span.end) continue;
    if (date < span.start) return { phase: "before", span, daysUntil: diffDays(date, span.start) };
    const day = diffDays(span.start, date) + 1;
    return { phase: "during", span, day, lastTen: day > span.days - 10 };
  }
  // Unreachable: the next year's Ramadan always lies ahead.
  const span = ramadanSpan(hy + 1, country, overrides);
  return { phase: "before", span, daysUntil: diffDays(date, span.start) };
}

export function isRamadanDay(date: string, country: CountryCode, overrides?: VerifiedDate[]): boolean {
  return ramadanInfo(date, country, overrides).phase === "during";
}
