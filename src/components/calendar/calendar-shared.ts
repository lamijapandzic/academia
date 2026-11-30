import type { CalendarItem } from "@/lib/domain/calendar";
import type { Course, CourseColor, EventKind } from "@/lib/domain/types";
import { courseColor } from "@/lib/course-colors";
import { addDays, addMonths, startOfIsoWeek } from "@/lib/domain/time";

export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  lecture: "Lecture",
  tutorial: "Tutorial",
  lab: "Lab",
  exam: "Exam",
  quiz: "Quiz",
  assignment: "Deadline",
  presentation: "Presentation",
  study: "Study session",
  office_hours: "Office hours",
  university: "University event",
  personal: "Personal",
  holiday: "Holiday",
};

const KIND_COLOR: Partial<Record<EventKind, CourseColor>> = {
  personal: "slate",
  university: "indigo",
  holiday: "stone",
  study: "teal",
};

/** Course colour for course items; a muted kind colour otherwise. */
export function itemColor(item: Pick<CalendarItem, "course_id" | "kind">, courses: Map<string, Course>) {
  const c = item.course_id ? courses.get(item.course_id) : undefined;
  return courseColor(c?.color ?? KIND_COLOR[item.kind] ?? "stone");
}

export type CalendarViewMode = "day" | "week" | "month" | "agenda" | "semester";

/** Visible date range for a view anchored on `date`. */
export function rangeFor(view: CalendarViewMode, date: string, semester?: { start_date: string; end_date: string } | null): { from: string; to: string } {
  if (view === "day") return { from: date, to: date };
  if (view === "week") {
    const from = startOfIsoWeek(date);
    return { from, to: addDays(from, 6) };
  }
  if (view === "month") {
    const first = `${date.slice(0, 7)}-01`;
    const from = startOfIsoWeek(first);
    return { from, to: addDays(from, 41) };
  }
  if (view === "semester" && semester) return { from: startOfIsoWeek(semester.start_date), to: semester.end_date };
  return { from: date, to: addDays(date, 30) };
}

export function shift(view: CalendarViewMode, date: string, dir: 1 | -1): string {
  if (view === "day") return addDays(date, dir);
  if (view === "week") return addDays(date, 7 * dir);
  if (view === "month") return addMonths(`${date.slice(0, 7)}-01`, dir);
  if (view === "agenda") return addDays(date, 30 * dir);
  return date;
}

export const SOURCE_LABEL = { event: "Events", class: "Classes", assessment: "Exams & deadlines", task: "Tasks", study: "Study blocks" } as const;
