import type { Assessment, Course, ISODate, Task } from "./types";
import { daysBetween } from "./time";
import { isDone, isOverdue } from "./tasks";

export interface UpcomingExam {
  assessment: Assessment;
  course: Course;
  days: number;
}

export interface UpcomingDeadline {
  source: "task" | "assessment";
  id: string;
  title: string;
  course: Course | null;
  due_date: ISODate;
  due_time: string | null;
  days: number;
  overdue: boolean;
  task: Task | null;
}

const EXAM_KINDS = new Set<Assessment["kind"]>(["exam", "midterm", "quiz"]);

function activeCourses(courses: Course[], semesterId: string | null) {
  return new Map(courses.filter((c) => !c.is_archived && (semesterId == null || c.semester_id === semesterId)).map((c) => [c.id, c]));
}

/** Pending exams, midterms and quizzes from today on, soonest first. */
export function upcomingExams(assessments: Assessment[], courses: Course[], today: ISODate, semesterId: string | null = null, withinDays = 60): UpcomingExam[] {
  const byId = activeCourses(courses, semesterId);
  return assessments
    .filter((a) => EXAM_KINDS.has(a.kind) && a.status === "pending" && a.due_date && a.due_date >= today && byId.has(a.course_id))
    .map((a) => ({ assessment: a, course: byId.get(a.course_id)!, days: daysBetween(today, a.due_date!) }))
    .filter((e) => e.days <= withinDays)
    .sort((a, b) => a.days - b.days || (a.assessment.due_time ?? "").localeCompare(b.assessment.due_time ?? ""));
}

/**
 * Overdue and upcoming deadlines: unfinished tasks, plus non-exam assessments
 * that have no linked task (so the same deadline is never listed twice).
 */
export function upcomingDeadlines(
  tasks: Task[],
  assessments: Assessment[],
  courses: Course[],
  today: ISODate,
  nowMinutes: number,
  semesterId: string | null = null,
  withinDays = 14,
): UpcomingDeadline[] {
  const byId = activeCourses(courses, semesterId);
  const linked = new Set(tasks.map((t) => t.assessment_id).filter(Boolean));
  const fromTasks: UpcomingDeadline[] = tasks
    .filter((t) => !isDone(t) && t.due_date && (t.course_id == null || byId.has(t.course_id)))
    .map((t) => ({
      source: "task" as const,
      id: t.id,
      title: t.title,
      course: t.course_id ? (byId.get(t.course_id) ?? null) : null,
      due_date: t.due_date!,
      due_time: t.due_time,
      days: daysBetween(today, t.due_date!),
      overdue: isOverdue(t, today, nowMinutes),
      task: t,
    }));
  const fromAssessments: UpcomingDeadline[] = assessments
    .filter((a) => !EXAM_KINDS.has(a.kind) && a.status === "pending" && a.due_date && a.due_date >= today && byId.has(a.course_id) && !linked.has(a.id))
    .map((a) => ({
      source: "assessment" as const,
      id: a.id,
      title: a.name,
      course: byId.get(a.course_id)!,
      due_date: a.due_date!,
      due_time: a.due_time,
      days: daysBetween(today, a.due_date!),
      overdue: false,
      task: null,
    }));
  return [...fromTasks, ...fromAssessments]
    .filter((d) => d.overdue || d.days <= withinDays)
    .filter((d) => d.overdue || d.days >= 0)
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.due_date.localeCompare(b.due_date) || (a.due_time ?? "99").localeCompare(b.due_time ?? "99"));
}
