import { isoToUTC } from "@/lib/domain/time";
import type { InstructorRole, SessionKind } from "@/lib/domain/types";

/** Formats a wall-clock ISO date without shifting it through a time zone. */
export function formatDate(date: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }, locale = "en-GB") {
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
