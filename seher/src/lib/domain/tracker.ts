/** Personal worship log: pure data and statistics (stored only on the device). */
import { addDays } from "./time";

export const TRACKED_PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
export type TrackedPrayer = (typeof TRACKED_PRAYERS)[number];
export const FAST_KINDS = ["none", "ramadan", "voluntary", "qada"] as const;
export type FastKind = (typeof FAST_KINDS)[number];

export interface DayLog {
  prayers: Record<TrackedPrayer, boolean>;
  fast: FastKind;
  quranPages: number;
}

export interface TrackerData {
  version: 1;
  days: Record<string, DayLog>;
  /** Missed obligatory fasts the user has to make up, as they set it. */
  qadaOwed: number;
}

export const EMPTY_TRACKER: TrackerData = { version: 1, days: {}, qadaOwed: 0 };

export function emptyDay(): DayLog {
  return { prayers: { fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false }, fast: "none", quranPages: 0 };
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const int = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0);

/** Accepts untrusted JSON (localStorage, imported file) and returns valid data. */
export function sanitizeTracker(raw: unknown): TrackerData {
  if (!raw || typeof raw !== "object") return { ...EMPTY_TRACKER, days: {} };
  const r = raw as { days?: unknown; qadaOwed?: unknown };
  const days: Record<string, DayLog> = {};
  if (r.days && typeof r.days === "object") {
    for (const [date, v] of Object.entries(r.days as Record<string, unknown>)) {
      if (!ISO.test(date) || !v || typeof v !== "object") continue;
      const d = v as { prayers?: Record<string, unknown>; fast?: unknown; quranPages?: unknown };
      const log = emptyDay();
      for (const p of TRACKED_PRAYERS) log.prayers[p] = d.prayers?.[p] === true;
      log.fast = (FAST_KINDS as readonly unknown[]).includes(d.fast) ? (d.fast as FastKind) : "none";
      log.quranPages = int(d.quranPages, 604);
      if (!isEmpty(log)) days[date] = log;
    }
  }
  return { version: 1, days, qadaOwed: int(r.qadaOwed, 10000) };
}

export function isEmpty(d: DayLog): boolean {
  return d.fast === "none" && d.quranPages === 0 && TRACKED_PRAYERS.every((p) => !d.prayers[p]);
}

export function prayersDone(d: DayLog | undefined): number {
  return d ? TRACKED_PRAYERS.filter((p) => d.prayers[p]).length : 0;
}

/** Days in a row with all five prayers, ending today (or yesterday if today is not complete yet). */
export function prayerStreak(data: TrackerData, today: string): number {
  let day = prayersDone(data.days[today]) === 5 ? today : addDays(today, -1);
  let n = 0;
  while (prayersDone(data.days[day]) === 5) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

export interface Summary {
  prayers: number;
  prayersPossible: number;
  fasts: number;
  quranPages: number;
}

/** Totals over the `days` days ending on `today`. */
export function summary(data: TrackerData, today: string, days = 7): Summary {
  let prayers = 0, fasts = 0, quranPages = 0;
  for (let i = 0; i < days; i++) {
    const d = data.days[addDays(today, -i)];
    prayers += prayersDone(d);
    if (d && d.fast !== "none") fasts++;
    quranPages += d?.quranPages ?? 0;
  }
  return { prayers, prayersPossible: days * 5, fasts, quranPages };
}

/** Ramadan fasts logged between two dates inclusive. */
export function fastsBetween(data: TrackerData, from: string, to: string, kind: FastKind): number {
  return Object.entries(data.days).filter(([date, d]) => date >= from && date <= to && d.fast === kind).length;
}

export function qadaRemaining(data: TrackerData): number {
  const made = Object.values(data.days).filter((d) => d.fast === "qada").length;
  return Math.max(0, data.qadaOwed - made);
}

export function setDay(data: TrackerData, date: string, log: DayLog): TrackerData {
  const days = { ...data.days };
  if (isEmpty(log)) delete days[date];
  else days[date] = log;
  return { ...data, days };
}

export function lastDays(today: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(today, i - n + 1));
}

