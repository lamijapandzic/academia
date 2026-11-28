import type { ISODate, TimeOfDay } from "./types";

/**
 * Wall-clock moment in the student's configured time zone. All academic
 * scheduling logic operates on wall-clock values so results do not depend on
 * the server's or browser's own time zone.
 */
export interface WallClock {
  date: ISODate;
  /** Minutes since local midnight, 0–1439. */
  minutes: number;
  /** ISO weekday, 1 = Monday … 7 = Sunday. */
  weekday: number;
}

const DAY_MS = 86_400_000;

export function isoToUTC(date: ISODate): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function utcToISO(ms: number): ISODate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: ISODate, days: number): ISODate {
  return utcToISO(isoToUTC(date) + days * DAY_MS);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((isoToUTC(b) - isoToUTC(a)) / DAY_MS);
}

export function isoWeekday(date: ISODate): number {
  const day = new Date(isoToUTC(date)).getUTCDay(); // 0 = Sunday
  return day === 0 ? 7 : day;
}

export function timeToMinutes(t: TimeOfDay): number {
  const [h, m] = t.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToTime(minutes: number): TimeOfDay {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Wall-clock reading of `instant` in `timeZone` (falls back to UTC when invalid). */
export function wallClock(instant: Date, timeZone: string): WallClock {
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const date = `${get("year")}-${get("month")}-${get("day")}`;
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  return { date, minutes, weekday: isoWeekday(date) };
}

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/** "45m", "2h", "1h 30m", "3d 4h". */
export function formatDuration(totalMinutes: number): string {
  const m = Math.max(0, Math.round(totalMinutes));
  if (m < 60) return `${m}m`;
  if (m < 60 * 24) {
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return rest ? `${h}h ${rest}m` : `${h}h`;
  }
  const d = Math.floor(m / (60 * 24));
  const h = Math.floor((m % (60 * 24)) / 60);
  return h ? `${d}d ${h}h` : `${d}d`;
}

export const WEEKDAYS = [
  { value: 1, short: "Mon", long: "Monday" },
  { value: 2, short: "Tue", long: "Tuesday" },
  { value: 3, short: "Wed", long: "Wednesday" },
  { value: 4, short: "Thu", long: "Thursday" },
  { value: 5, short: "Fri", long: "Friday" },
  { value: 6, short: "Sat", long: "Saturday" },
  { value: 7, short: "Sun", long: "Sunday" },
] as const;

export function weekdayName(weekday: number, variant: "short" | "long" = "long"): string {
  return WEEKDAYS.find((w) => w.value === weekday)?.[variant] ?? "";
}

/** Offset of `timeZone` from UTC at `instant`, in minutes (e.g. +60 for CET). */
export function zoneOffsetMinutes(instant: Date, timeZone: string): number {
  const wc = wallClock(instant, timeZone);
  const asUtc = isoToUTC(wc.date) + wc.minutes * 60_000;
  const actual = Math.floor(instant.getTime() / 60_000) * 60_000;
  return Math.round((asUtc - actual) / 60_000);
}

/**
 * The instant at which the wall clock in `timeZone` shows `date` + `minutes`.
 * Uses two passes so it is correct across daylight-saving transitions; for
 * non-existent local times (spring-forward gap) it returns the shifted instant.
 */
export function zonedToInstant(date: ISODate, minutes: number, timeZone: string): Date {
  const tz = isValidTimeZone(timeZone) ? timeZone : "UTC";
  const naive = isoToUTC(date) + minutes * 60_000;
  let guess = naive - zoneOffsetMinutes(new Date(naive), tz) * 60_000;
  guess = naive - zoneOffsetMinutes(new Date(guess), tz) * 60_000;
  return new Date(guess);
}

/** ISO date of the Monday on or before `date`. */
export function startOfIsoWeek(date: ISODate): ISODate {
  return addDays(date, 1 - isoWeekday(date));
}

/** Adds whole months, clamping to the month's last day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(date: ISODate, months: number): ISODate {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = total % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return utcToISO(Date.UTC(ny, nm, Math.min(d, last)));
}
