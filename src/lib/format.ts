import { isoToUTC } from "@/lib/domain/time";
import type { InstructorRole, SessionKind } from "@/lib/domain/types";

let displayLocale = "en-GB";
/** The locale dates are shown in; set by the app shell from the interface language. */
/** Fallbacks for runtimes without locale data (Chromium ships no Bosnian; Serbian Latin uses the same month names). */
const LOCALE_FALLBACKS: Record<string, string[]> = { "bs-BA": ["bs-BA", "sr-Latn-BA", "sr-Latn", "hr-HR"], "tr-TR": ["tr-TR"], "en-GB": ["en-GB"] };
/** Checks real output: some runtimes claim a locale but print placeholder months like "M12". */
function hasLocaleData(l: string): boolean {
  try {
    const month = new Intl.DateTimeFormat(l, { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 11, 1)));
    return !/^M\d+$/.test(month) && (l.startsWith("en") || month !== "December");
  } catch {
    return false;
  }
}
export function resolveLocale(locale: string, supported: (l: string) => boolean = hasLocaleData): string {
  return (LOCALE_FALLBACKS[locale] ?? [locale]).find(supported) ?? "en-GB";
}
export function setDisplayLocale(locale: string) {
  displayLocale = resolveLocale(locale);
}
export function getDisplayLocale() {
  return displayLocale;
}

/** Formats a wall-clock ISO date without shifting it through a time zone. */
export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }, locale = displayLocale) {
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(new Date(isoToUTC(date)));
}

export function formatDateRange(start: string, end: string) {
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return `${formatDate(start, sameYear ? { day: "numeric", month: "short" } : undefined)} – ${formatDate(end)}`;
}

export function greeting(minutes: number): string {
  if (minutes < 5 * 60) return "Good evening";
  if (minutes < 12 * 60) return "Good morning";
  if (minutes < 18 * 60) return "Good afternoon";
  return "Good evening";
}

export function greetingKey(minutes: number): "greeting.morning" | "greeting.afternoon" | "greeting.evening" {
  if (minutes < 5 * 60 || minutes >= 18 * 60) return "greeting.evening";
  return minutes < 12 * 60 ? "greeting.morning" : "greeting.afternoon";
}

export function firstName(fullName: string | null | undefined): string | null {
  const first = fullName?.trim().split(/\s+/)[0];
  return first || null;
}

export const SESSION_KIND_LABEL: Record<SessionKind, string> = {
  lecture: "Lecture",
  tutorial: "Tutorial",
  lab: "Lab",
  seminar: "Seminar",
  office_hours: "Office hours",
};

export const INSTRUCTOR_ROLE_LABEL: Record<InstructorRole, string> = {
  professor: "Professor",
  lecturer: "Lecturer",
  teaching_assistant: "Teaching assistant",
  lab_instructor: "Lab instructor",
  other: "Other",
};

export function formatCredits(credits: number | null, unit: "ECTS" | "credits"): string | null {
  if (credits == null) return null;
  const n = Number.isInteger(credits) ? String(credits) : credits.toFixed(1);
  return unit === "ECTS" ? `${n} ECTS` : `${n} credit${credits === 1 ? "" : "s"}`;
}

/**
 * Half-up rounding that first strips binary floating-point noise, so a value
 * that is mathematically 63.75 (but computed as 63.74999999999999) rounds to 63.8.
 */
export function roundHalfUp(value: number, decimals: number): number {
  const f = 10 ** decimals;
  const scaled = Number((value * f).toPrecision(12));
  return Math.round(scaled) / f;
}

/** "79.4%" — trailing zeros trimmed; em dash for null. */
export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${roundHalfUp(value, decimals).toString()}%`;
}

export function formatNumber(value: number | null | undefined, decimals = 2): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return roundHalfUp(value, decimals).toString();
}

/** Parses "17", "17/20" or "85%" into earned points for an assessment out of `max`. */
export function parseScore(input: string, max: number): { earned: number; max?: number } | null {
  const v = input.trim().replace(",", ".");
  if (!v) return null;
  const pct = /^(\d+(?:\.\d+)?)\s*%$/.exec(v);
  if (pct) return { earned: (Number(pct[1]) / 100) * max };
  const frac = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(v);
  if (frac) {
    const d = Number(frac[2]);
    if (d <= 0) return null;
    return { earned: Number(frac[1]), max: d };
  }
  if (/^\d+(?:\.\d+)?$/.test(v)) return { earned: Number(v) };
  return null;
}

export const ASSESSMENT_KIND_LABEL: Record<string, string> = {
  exam: "Exam",
  midterm: "Midterm",
  quiz: "Quiz",
  assignment: "Assignment",
  project: "Project",
  presentation: "Presentation",
  lab: "Lab",
  participation: "Participation",
  other: "Other",
};

/** "just now", "5 min ago", "3 h ago", "yesterday", then a date. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const diff = (now.getTime() - new Date(iso).getTime()) / 1000;
  if (diff < 45) return "just now";
  if (diff < 3600) return `${Math.max(1, Math.round(diff / 60))} min ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)} h ago`;
  if (diff < 172800) return "yesterday";
  return formatDate(iso.slice(0, 10));
}
