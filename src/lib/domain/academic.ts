import type { Course, CourseSchedule, ISODate, Semester, UUID } from "./types";
import { addDays, daysBetween, timeToMinutes, type WallClock } from "./time";

export type SemesterStatus = "upcoming" | "active" | "ended";

export interface SemesterProgress {
  status: SemesterStatus;
  /** 0–100, elapsed share of the semester's calendar days. */
  percent: number;
  /** 1-based teaching week for active semesters; null otherwise. */
  week: number | null;
  totalWeeks: number;
  totalDays: number;
  daysElapsed: number;
  daysRemaining: number;
  /** Days until the semester starts (upcoming only). */
  daysUntilStart: number | null;
}

/**
 * Progress through a semester. Start and end dates are inclusive. Weeks are
 * counted from the start date in blocks of seven days, so a semester starting
 * on a Wednesday has its week boundaries on Wednesdays.
 */
export function semesterProgress(semester: Pick<Semester, "start_date" | "end_date">, today: ISODate): SemesterProgress {
  const totalDays = Math.max(1, daysBetween(semester.start_date, semester.end_date) + 1);
  const totalWeeks = Math.ceil(totalDays / 7);
  const sinceStart = daysBetween(semester.start_date, today);

  if (sinceStart < 0) {
    return { status: "upcoming", percent: 0, week: null, totalWeeks, totalDays, daysElapsed: 0, daysRemaining: totalDays, daysUntilStart: -sinceStart };
  }
  if (sinceStart >= totalDays) {
    return { status: "ended", percent: 100, week: null, totalWeeks, totalDays, daysElapsed: totalDays, daysRemaining: 0, daysUntilStart: null };
  }
  const daysElapsed = sinceStart + 1;
  return {
    status: "active",
    percent: Math.round((daysElapsed / totalDays) * 1000) / 10,
    week: Math.floor(sinceStart / 7) + 1,
    totalWeeks,
    totalDays,
    daysElapsed,
    daysRemaining: totalDays - daysElapsed,
    daysUntilStart: null,
  };
}

/**
 * Picks the semester the workspace should focus on:
 * 1. the user's explicit choice, if it still exists and is not archived;
 * 2. a semester whose dates contain today (the latest-starting one if several);
 * 3. the nearest upcoming semester;
 * 4. the most recently ended semester.
 */
export function pickCurrentSemester(semesters: Semester[], preferredId: UUID | null, today: ISODate): Semester | null {
  const usable = semesters.filter((s) => !s.is_archived);
  if (preferredId) {
    const preferred = usable.find((s) => s.id === preferredId);
    if (preferred) return preferred;
  }
  if (usable.length === 0) return null;
  const active = usable
    .filter((s) => s.start_date <= today && s.end_date >= today)
    .sort((a, b) => b.start_date.localeCompare(a.start_date));
  if (active[0]) return active[0];
  const upcoming = usable.filter((s) => s.start_date > today).sort((a, b) => a.start_date.localeCompare(b.start_date));
  if (upcoming[0]) return upcoming[0];
  return [...usable].sort((a, b) => b.end_date.localeCompare(a.end_date))[0] ?? null;
}

export interface ClassOccurrence {
  schedule: CourseSchedule;
  course: Course;
  date: ISODate;
  startMinutes: number;
  endMinutes: number;
}

function inSemester(date: ISODate, semester: Pick<Semester, "start_date" | "end_date"> | null): boolean {
  return !semester || (date >= semester.start_date && date <= semester.end_date);
}

/** All class sessions on `date`, ordered by start time. Archived courses are excluded. */
export function classesOn(
  date: ISODate,
  weekday: number,
  schedules: CourseSchedule[],
  courses: Course[],
  semester: Pick<Semester, "start_date" | "end_date"> | null = null,
): ClassOccurrence[] {
  if (!inSemester(date, semester)) return [];
  const byId = new Map(courses.filter((c) => !c.is_archived).map((c) => [c.id, c]));
  return schedules
    .filter((s) => s.weekday === weekday && byId.has(s.course_id))
    .map((schedule) => ({
      schedule,
      course: byId.get(schedule.course_id)!,
      date,
      startMinutes: timeToMinutes(schedule.start_time),
      endMinutes: timeToMinutes(schedule.end_time),
    }))
    .sort((a, b) => a.startMinutes - b.startMinutes || a.course.name.localeCompare(b.course.name));
}

export interface NextClass extends ClassOccurrence {
  /** Minutes from now until the session starts (negative while in progress). */
  minutesUntilStart: number;
  inProgress: boolean;
}

/** The session currently in progress, or else the next one within the coming week. */
export function nextClass(
  now: WallClock,
  schedules: CourseSchedule[],
  courses: Course[],
  semester: Pick<Semester, "start_date" | "end_date"> | null = null,
): NextClass | null {
  for (let offset = 0; offset <= 7; offset++) {
    const date = addDays(now.date, offset);
    const weekday = ((now.weekday - 1 + offset) % 7) + 1;
    const candidates = classesOn(date, weekday, schedules, courses, semester).filter(
      (c) => offset > 0 || c.endMinutes > now.minutes,
    );
    const first = candidates[0];
    if (first) {
      const minutesUntilStart = offset * 1440 + first.startMinutes - now.minutes;
      return { ...first, minutesUntilStart, inProgress: minutesUntilStart <= 0 };
    }
  }
  return null;
}

/** Scheduled class minutes per ISO weekday (index 0 = Monday). */
export function weeklyLoad(schedules: CourseSchedule[], courses: Course[]): number[] {
  const active = new Set(courses.filter((c) => !c.is_archived).map((c) => c.id));
  const load = [0, 0, 0, 0, 0, 0, 0];
  for (const s of schedules) {
    if (!active.has(s.course_id)) continue;
    const idx = s.weekday - 1;
    load[idx] = (load[idx] ?? 0) + Math.max(0, timeToMinutes(s.end_time) - timeToMinutes(s.start_time));
  }
  return load;
}

export interface CreditSummary {
  ects: number;
  credits: number;
  courseCount: number;
  unweightedCount: number;
}

export function creditSummary(courses: Course[]): CreditSummary {
  const result: CreditSummary = { ects: 0, credits: 0, courseCount: 0, unweightedCount: 0 };
  for (const c of courses) {
    if (c.is_archived) continue;
    result.courseCount++;
    if (c.credits == null) {
      result.unweightedCount++;
      continue;
    }
    if (c.credit_unit === "ECTS") result.ects += c.credits;
    else result.credits += c.credits;
  }
  result.ects = Math.round(result.ects * 100) / 100;
  result.credits = Math.round(result.credits * 100) / 100;
  return result;
}

export interface ScheduleConflict {
  a: CourseSchedule;
  b: CourseSchedule;
  overlapMinutes: number;
}

/** Pairs of sessions on the same weekday whose time ranges overlap. Touching ranges do not conflict. */
export function scheduleConflicts(schedules: CourseSchedule[]): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const sorted = [...schedules].sort(
    (x, y) => x.weekday - y.weekday || timeToMinutes(x.start_time) - timeToMinutes(y.start_time),
  );
  for (let i = 0; i < sorted.length; i++) {
    const a = sorted[i]!;
    const aEnd = timeToMinutes(a.end_time);
    for (let j = i + 1; j < sorted.length; j++) {
      const b = sorted[j]!;
      if (b.weekday !== a.weekday) break;
      const bStart = timeToMinutes(b.start_time);
      if (bStart >= aEnd) break;
      const overlap = Math.min(aEnd, timeToMinutes(b.end_time)) - bStart;
      if (overlap > 0) conflicts.push({ a, b, overlapMinutes: overlap });
    }
  }
  return conflicts;
}

/** Suggests a semester name from its start date, e.g. "Winter 2026/27" or "Summer 2027". */
export function suggestSemesterName(start: ISODate): string {
  const [y, m] = start.split("-").map(Number);
  const year = y ?? new Date().getFullYear();
  const month = m ?? 1;
  if (month >= 8 || month <= 1) {
    const startYear = month <= 1 ? year - 1 : year;
    return `Winter ${startYear}/${String((startYear + 1) % 100).padStart(2, "0")}`;
  }
  return `Summer ${year}`;
}
