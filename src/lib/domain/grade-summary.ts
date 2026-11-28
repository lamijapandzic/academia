import type { Assessment, AssessmentCategory, Course, GradingScheme, Semester } from "./types";
import { bandFor, computeCourseGrade, computeGpa, isPassing, type CourseGrade, type GpaResult, type Overrides, type ScaleBand } from "./grades";

export interface CourseGradeSummary {
  course: Course;
  scheme: GradingScheme | null;
  categories: AssessmentCategory[];
  assessments: Assessment[];
  grade: CourseGrade;
  /** Value shown as "the" grade: manual final, final, or current average. */
  display_percent: number | null;
  /** final = all work graded (or entered manually); current = in progress; none = nothing graded. */
  display_kind: "final" | "current" | "none";
  band: ScaleBand | null;
  passing: boolean | null;
  /** Counts toward GPA (has a scheme, not pass/fail, enabled). */
  gpa_eligible: boolean;
}

export function summarizeCourse(
  course: Course,
  scheme: GradingScheme | null,
  allCategories: AssessmentCategory[],
  allAssessments: Assessment[],
  overrides: Overrides = {},
): CourseGradeSummary {
  const categories = allCategories.filter((c) => c.course_id === course.id).sort((a, b) => a.position - b.position);
  const assessments = allAssessments.filter((a) => a.course_id === course.id).sort((a, b) => a.position - b.position);
  const grade = computeCourseGrade({ mode: scheme?.mode ?? "weighted" }, categories, assessments, overrides);
  let display: number | null;
  let kind: CourseGradeSummary["display_kind"];
  if (scheme?.manual_final_percent != null) {
    display = scheme.manual_final_percent;
    kind = "final";
  } else if (grade.final_percent != null) {
    display = grade.final_percent;
    kind = "final";
  } else if (grade.current_percent != null) {
    display = grade.current_percent;
    kind = "current";
  } else {
    display = null;
    kind = "none";
  }
  const scale = scheme?.scale ?? [];
  return {
    course,
    scheme,
    categories,
    assessments,
    grade,
    display_percent: display,
    display_kind: kind,
    band: bandFor(display, scale),
    passing: scheme ? isPassing(display, grade, scheme.pass_percent) : null,
    gpa_eligible: Boolean(scheme && !scheme.pass_fail && scheme.counts_toward_gpa && scale.some((b) => b.points != null)),
  };
}

export interface SemesterGpa {
  semester: Semester;
  gpa: GpaResult;
  /** True when at least one counted course is still in progress (GPA is a projection). */
  provisional: boolean;
}

export function semesterGpa(semester: Semester, summaries: CourseGradeSummary[]): SemesterGpa {
  const own = summaries.filter((s) => s.course.semester_id === semester.id && !s.course.is_archived);
  const entries = own.map((s) => ({ credits: s.course.credits, points: s.band?.points ?? null, counts: s.gpa_eligible && s.display_percent != null }));
  return {
    semester,
    gpa: computeGpa(entries),
    provisional: own.some((s) => s.gpa_eligible && s.display_kind === "current"),
  };
}

export function cumulativeGpa(summaries: CourseGradeSummary[]): GpaResult & { provisional: boolean } {
  const usable = summaries.filter((s) => !s.course.is_archived || s.display_kind === "final");
  return {
    ...computeGpa(usable.map((s) => ({ credits: s.course.credits, points: s.band?.points ?? null, counts: s.gpa_eligible && s.display_percent != null }))),
    provisional: usable.some((s) => s.gpa_eligible && s.display_kind === "current"),
  };
}

/** Credits from courses that are finished and passed. */
export function passedCredits(summaries: CourseGradeSummary[], semesterId: string | null): number {
  return summaries
    .filter((s) => (semesterId == null || s.course.semester_id === semesterId) && s.display_kind === "final" && s.passing)
    .reduce((sum, s) => sum + (s.course.credits ?? 0), 0);
}
