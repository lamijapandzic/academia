import type { CourseGradeSummary } from "@/lib/domain/grade-summary";
import type { Semester } from "@/lib/domain/types";
import type { CourseAttempt } from "./academic-record";

/** Key used to recognise repeated attempts of the same course. */
export function courseKey(c: { catalog_code: string | null; code: string | null; name: string }): string {
  if (c.catalog_code) return c.catalog_code.toUpperCase();
  if (c.code) return c.code.replace(/\s+/g, "").toUpperCase();
  return c.name.trim().toLowerCase();
}

/** Turns course grade summaries into attempts for the university rules. Archived courses stay on the record. */
export function buildAttempts(summaries: CourseGradeSummary[], semesters: Semester[]): CourseAttempt[] {
  const sem = new Map(semesters.map((s) => [s.id, s]));
  return summaries
    .filter((s) => sem.has(s.course.semester_id))
    .map((s) => ({
      id: s.course.id,
      key: courseKey(s.course),
      title: s.course.name,
      credits: s.course.credits,
      term_id: s.course.semester_id,
      term_start: sem.get(s.course.semester_id)!.start_date,
      status: s.course.enrollment_status,
      official_grade: s.course.official_grade,
      percent: s.display_percent,
      percent_final: s.display_kind === "final",
      rounding: s.scheme?.rounding ?? null,
    }));
}
