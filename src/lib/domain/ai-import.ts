import { z } from "zod";
import { foldText } from "./notes";
import { scheduleConflicts } from "./academic";
import type { Course, CourseSchedule } from "./types";

/*
 * Schemas the AI must fill when reading a syllabus or a timetable. They are
 * sent to the model as structured-output formats AND used to re-validate the
 * answer on the server. Everything extracted is a *proposal*: the student
 * reviews and edits it before anything is saved.
 */

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM");
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
const SESSION_KINDS = ["lecture", "tutorial", "lab", "seminar", "office_hours"] as const;
const ASSESSMENT_KINDS = ["exam", "midterm", "quiz", "assignment", "project", "presentation", "lab", "participation", "other"] as const;

export const extractedSessionSchema = z.object({
  course_hint: z.string().max(160).describe("Course code or name this session belongs to, exactly as written"),
  kind: z.enum(SESSION_KINDS),
  weekday: z.number().int().min(1).max(7).describe("1 = Monday … 7 = Sunday"),
  start_time: time,
  end_time: time,
  location: z.string().max(120).nullable(),
});

export const syllabusExtractionSchema = z.object({
  course: z.object({
    name: z.string().max(160),
    code: z.string().max(40).nullable(),
    credits: z.number().min(0).max(60).nullable(),
    credit_unit: z.enum(["ECTS", "credits"]).nullable(),
    description: z.string().max(2000).nullable(),
    learning_objectives: z.array(z.string().max(300)).max(20),
    prerequisites: z.array(z.string().max(120)).max(20),
    textbooks: z.array(z.string().max(300)).max(10),
  }),
  instructors: z
    .array(
      z.object({
        name: z.string().max(120),
        role: z.enum(["lecturer", "assistant", "coordinator", "other"]),
        office: z.string().max(120).nullable(),
        office_hours: z.string().max(200).nullable(),
      }),
    )
    .max(10),
  assessments: z
    .array(
      z.object({
        name: z.string().max(120),
        kind: z.enum(ASSESSMENT_KINDS),
        weight_percent: z.number().min(0).max(100).nullable().describe("Share of the final grade; null when the syllabus doesn't say"),
        count: z.number().int().min(1).max(30).describe("Number of items sharing this weight, e.g. 4 quizzes"),
        due_date: date.nullable(),
        min_required_percent: z.number().min(0).max(100).nullable(),
      }),
    )
    .max(30),
  pass_percent: z.number().min(0).max(100).nullable(),
  sessions: z.array(extractedSessionSchema).max(20),
  topics: z.array(z.object({ week: z.number().int().min(1).max(30).nullable(), title: z.string().max(200) })).max(40),
  notes: z.array(z.string().max(300)).max(10).describe("Anything ambiguous or missing the student should check"),
});
export type SyllabusExtraction = z.infer<typeof syllabusExtractionSchema>;

export const timetableExtractionSchema = z.object({
  sessions: z.array(extractedSessionSchema).max(60),
  notes: z.array(z.string().max(300)).max(10),
});
export type TimetableExtraction = z.infer<typeof timetableExtractionSchema>;

/* ------------------------------------------------------------------ */
/* Review                                                               */
/* ------------------------------------------------------------------ */

export interface ImportIssue {
  level: "error" | "warning";
  message: string;
}

/** Checks a syllabus extraction before it is shown for review. */
export function reviewSyllabus(x: SyllabusExtraction, existing: Pick<Course, "id" | "name" | "code" | "semester_id">[], semesterId: string | null): ImportIssue[] {
  const issues: ImportIssue[] = [];
  if (!x.course.name.trim()) issues.push({ level: "error", message: "No course name was found — enter one." });
  const weighted = x.assessments.filter((a) => a.weight_percent != null);
  const total = weighted.reduce((s, a) => s + (a.weight_percent ?? 0), 0);
  if (x.assessments.length && !weighted.length) issues.push({ level: "warning", message: "The syllabus gives no weights — add them before grades can be calculated." });
  else if (weighted.length && Math.abs(total - 100) > 0.01) issues.push({ level: "warning", message: `Assessment weights add up to ${round(total)}%, not 100%.` });
  if (weighted.length && weighted.length < x.assessments.length) issues.push({ level: "warning", message: `${x.assessments.length - weighted.length} assessment(s) have no weight.` });
  const dup = existing.find(
    (c) => (semesterId == null || c.semester_id === semesterId) && ((x.course.code && c.code && foldText(c.code).replace(/\s+/g, "") === foldText(x.course.code).replace(/\s+/g, "")) || foldText(c.name) === foldText(x.course.name)),
  );
  if (dup) issues.push({ level: "warning", message: `“${dup.name}” already exists in this semester — importing creates a second course.` });
  for (const s of x.sessions) if (s.end_time <= s.start_time) issues.push({ level: "error", message: `A ${s.kind} on day ${s.weekday} ends before it starts.` });
  return issues;
}

/** Finds the existing course a timetable row refers to (code first, then name). */
export function matchCourse(hint: string, courses: Pick<Course, "id" | "name" | "code">[]): string | null {
  const h = foldText(hint).replace(/\s+/g, "");
  if (!h) return null;
  const byCode = courses.find((c) => c.code && foldText(c.code).replace(/\s+/g, "") === h);
  if (byCode) return byCode.id;
  const byCodePrefix = courses.find((c) => c.code && h.startsWith(foldText(c.code).replace(/\s+/g, "")));
  if (byCodePrefix) return byCodePrefix.id;
  const byName = courses.find((c) => foldText(c.name).replace(/\s+/g, "") === h || (h.length > 4 && foldText(c.name).replace(/\s+/g, "").includes(h)));
  return byName?.id ?? null;
}

/** Overlaps between proposed sessions and the existing timetable (and among themselves). */
export function proposedConflicts(proposed: Omit<CourseSchedule, "id" | "user_id" | "created_at" | "updated_at">[], existing: CourseSchedule[]) {
  const stamp = "";
  const asRows = proposed.map((p, i) => ({ ...p, id: `new-${i}`, user_id: "", created_at: stamp, updated_at: stamp }));
  return scheduleConflicts([...existing, ...asRows]).filter((c) => c.a.id.startsWith("new-") || c.b.id.startsWith("new-"));
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}

/* ------------------------------------------------------------------ */
/* Study material generation (Phase 5)                                  */
/* ------------------------------------------------------------------ */

export const generatedFlashcardsSchema = z.object({
  cards: z
    .array(
      z.object({
        front: z.string().min(1).max(600).describe("Question or cloze text; use {{c1::…}} for cloze deletions"),
        back: z.string().max(1200).describe("Answer; empty for cloze cards"),
      }),
    )
    .max(40),
});
export type GeneratedFlashcards = z.infer<typeof generatedFlashcardsSchema>;

export const generatedQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        kind: z.enum(["single_choice", "multiple_choice", "true_false", "numeric", "short_text"]),
        prompt: z.string().min(1).max(2000),
        choices: z.array(z.object({ text: z.string().min(1).max(400), correct: z.boolean() })).max(6).describe("Only for choice questions"),
        truth: z.boolean().nullable().describe("Only for true_false"),
        value: z.number().nullable().describe("Only for numeric"),
        tolerance: z.number().min(0).nullable(),
        unit: z.string().max(40).nullable(),
        accepted: z.array(z.string().max(200)).max(8).describe("Only for short_text"),
        explanation: z.string().max(1500),
      }),
    )
    .max(25),
});
export type GeneratedQuestions = z.infer<typeof generatedQuestionsSchema>;

/** Keeps only generated questions whose answer key is internally consistent, so auto-grading stays deterministic. */
export function validGeneratedQuestions(q: GeneratedQuestions["questions"]): GeneratedQuestions["questions"] {
  return q.filter((x) => {
    if (x.kind === "single_choice") return x.choices.length >= 2 && x.choices.filter((c) => c.correct).length === 1;
    if (x.kind === "multiple_choice") return x.choices.length >= 2 && x.choices.some((c) => c.correct);
    if (x.kind === "true_false") return x.truth != null;
    if (x.kind === "numeric") return x.value != null && Number.isFinite(x.value);
    return x.accepted.length > 0;
  });
}

export const answerEstimateSchema = z.object({
  score_percent: z.number().min(0).max(100),
  covered: z.array(z.string().max(300)).max(20),
  missing: z.array(z.string().max(300)).max(20),
  feedback: z.string().max(1500),
});
export type AnswerEstimate = z.infer<typeof answerEstimateSchema>;
