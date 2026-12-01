/**
 * Public university catalog snapshots (versioned JSON under /public/data/<university>/)
 * and the pure logic that turns a syllabus into a student's course records.
 */
import { checkWeights, type WeightCheck } from "@/lib/domain/grades";
import type { AssessmentKind, CourseColor } from "@/lib/domain/types";
import type { UniversityRules } from "./types";
import { scaleFromRules } from "./registry";

export type SyllabusStatus = "current" | "historical" | "incomplete" | "not_retrieved" | "imported";

export interface SyllabusComponent {
  name: string;
  /** Total weight of the component in percent (never multiplied by quantity). */
  weight: number;
  /** Number of items sharing the weight (e.g. 3 quizzes). */
  quantity: number;
}

export interface CatalogSyllabus {
  slug: string;
  url: string;
  academic_year: string | null;
  semester: string | null;
  retrieved_at: string | null;
  status: SyllabusStatus;
  components: SyllabusComponent[];
  prerequisites: string[];
  weekly_hours: string | null;
  learning_outcomes: string[];
  weekly_topics: string[];
  /** Timetable per section as published on the syllabus (absent in older snapshots). */
  sections?: CatalogSection[];
  staff?: CatalogStaff[];
  office_hours?: { day: string; time: string; office: string | null }[];
  textbooks?: string[];
}

export interface CatalogSlot {
  /** ISO weekday, 1 = Monday. */
  weekday: number;
  start: string;
  end: string;
  venue: string | null;
}

export interface CatalogSection {
  kind: "lecture" | "tutorial" | "lab" | "seminar";
  /** Section number as published, e.g. "2" for MATH101.2. */
  section: string;
  slots: CatalogSlot[];
}

export interface CatalogStaff {
  name: string;
  role: "lecturer" | "assistant";
  title: string | null;
  email: string | null;
}

export interface CatalogCourse {
  code: string;
  title: string;
  ects: number | null;
  unit: string | null;
  syllabi: CatalogSyllabus[];
}

export interface CatalogSnapshot {
  university: string;
  generated_at: string;
  current_academic_year: string;
  notice: string;
  source: string;
  courses: CatalogCourse[];
}

export interface CurriculumCourse {
  code: string | null;
  alternatives?: string[];
  title: string;
  ects: number;
  elective: boolean;
}

export interface Curriculum {
  id: string;
  file: string;
  label: string;
  source_url: string;
  historical: boolean;
  double_degree: boolean;
  partner: string | null;
  program_title: string | null;
  academic_year: string | null;
  total_ects: number | null;
  applies_from_intake: string | null;
  semesters?: { number: number; ects: number; courses: CurriculumCourse[] }[];
}

export interface CurriculaSnapshot {
  university: string;
  generated_at: string;
  source: string;
  curricula: Curriculum[];
  /** Curricula whose PDF layout could not be parsed reliably; linked, not imported. */
  unparsed: Curriculum[];
}

export const STATUS_LABEL: Record<SyllabusStatus, string> = {
  current: "Current syllabus",
  historical: "Historical syllabus",
  incomplete: "Incomplete on source",
  not_retrieved: "Syllabus not retrieved",
  imported: "Imported from URL",
};

/** Normalised search over code and title (case- and diacritic-insensitive). */
export function searchCatalog(courses: CatalogCourse[], query: string, filters: { unit?: string | null; ects?: number | null } = {}): CatalogCourse[] {
  const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const q = fold(query.trim()).replace(/\s+/g, " ");
  const qCode = q.replace(/\s/g, "");
  return courses.filter((c) => {
    if (filters.unit && c.unit !== filters.unit) return false;
    if (filters.ects != null && c.ects !== filters.ects) return false;
    if (!q) return true;
    return fold(c.code).includes(qCode) || fold(c.title).includes(q) || fold(`${c.code} ${c.title}`).includes(q);
  });
}

/** Curriculum semester (1-based) for an intake year and a semester's start date. */
export function curriculumSemesterFor(enrollmentYear: number, semesterStart: string): number {
  const [y, m] = semesterStart.split("-").map(Number) as [number, number];
  // Fall terms start in Aug–Dec; spring terms in Jan–Jul belong to the previous academic year.
  const academicYearStart = m >= 8 ? y : y - 1;
  const yearIndex = academicYearStart - enrollmentYear;
  return Math.max(1, yearIndex * 2 + (m >= 8 ? 1 : 2));
}

const KIND_BY_NAME: [RegExp, AssessmentKind][] = [
  [/make-?up/i, "exam"],
  [/mid-?term/i, "midterm"],
  [/final/i, "exam"],
  [/quiz/i, "quiz"],
  [/lab/i, "lab"],
  [/present/i, "presentation"],
  [/project|paper|essay|portfolio/i, "project"],
  [/attendance|participation|activit/i, "participation"],
  [/exam|test/i, "exam"],
  [/assignment|homework|tutorial/i, "assignment"],
];

/** "Quizzes" → "Quiz", "Labs" → "Lab", "Activities" → "Activity"; compound names stay as they are. */
export function itemName(component: string): string {
  const n = component.trim();
  if (/[+&,/]| and /i.test(n)) return n;
  if (/zzes$/i.test(n)) return n.slice(0, -3);
  if (/ies$/i.test(n)) return `${n.slice(0, -3)}y`;
  if (/(ss|us)$/i.test(n)) return n;
  if (/s$/i.test(n)) return n.slice(0, -1);
  return n;
}

export function kindForComponent(name: string): AssessmentKind {
  return KIND_BY_NAME.find(([re]) => re.test(name))?.[1] ?? "other";
}

export interface ImportOptions {
  semester_id: string;
  color: CourseColor;
  section?: string | null;
  rules: UniversityRules;
}

export interface ImportPlan {
  course: {
    semester_id: string;
    name: string;
    code: string;
    credits: number | null;
    credit_unit: "ECTS";
    color: CourseColor;
    learning_objectives: string[];
    prerequisites: string[];
    catalog_university: string;
    catalog_code: string;
    catalog_source_url: string;
    syllabus_version: string;
    section: string | null;
    enrollment_status: "in_progress";
  };
  scheme: { mode: "weighted"; pass_percent: number; scale: ReturnType<typeof scaleFromRules>; university_id: string; rounding: "none" };
  categories: { key: number; name: string; weight: number; position: number }[];
  assessments: { categoryKey: number; name: string; kind: AssessmentKind; max_points: number; position: number }[];
  check: WeightCheck;
  warnings: string[];
  /** True when the student must explicitly confirm before importing. */
  needsConfirmation: boolean;
}

/**
 * Builds the records to create for a catalog course. A component with
 * quantity n becomes one category holding n equally weighted assessments —
 * the category keeps its total weight (20% for three quizzes stays 20%).
 */
export function planImport(course: Pick<CatalogCourse, "code" | "title" | "ects">, syllabus: CatalogSyllabus, opts: ImportOptions): ImportPlan {
  const comps = syllabus.components.filter((c) => c.name.trim());
  const check = checkWeights(comps);
  const warnings: string[] = [];
  if (syllabus.status === "historical") warnings.push(`This syllabus is for ${syllabus.academic_year ?? "an earlier year"}. Confirm the assessment plan with your instructor before relying on it.`);
  if (syllabus.status === "incomplete" || !check.ok) warnings.push(...check.problems);
  if (!syllabus.retrieved_at) warnings.push("Retrieval date unknown.");
  if (course.ects == null) warnings.push("ECTS credits are missing; GPA calculations need them.");

  const categories = comps.map((c, i) => ({ key: i, name: c.name.trim().slice(0, 80), weight: Math.round(c.weight * 100) / 100, position: i }));
  const assessments = comps.flatMap((c, i) => {
    const n = Math.max(1, Math.floor(c.quantity || 1));
    const base = itemName(c.name).slice(0, 110);
    return Array.from({ length: n }, (_, j) => ({
      categoryKey: i,
      name: n > 1 ? `${base} ${j + 1}` : c.name.trim().slice(0, 120),
      kind: kindForComponent(c.name),
      max_points: 100,
      position: i * 100 + j,
    }));
  });

  const version = [syllabus.academic_year?.replace("/", "-"), syllabus.semester].filter(Boolean).join(" ") || "Unknown term";
  return {
    course: {
      semester_id: opts.semester_id,
      name: course.title.slice(0, 160),
      code: course.code,
      credits: course.ects,
      credit_unit: "ECTS",
      color: opts.color,
      learning_objectives: syllabus.learning_outcomes.slice(0, 50).map((o) => o.slice(0, 300)),
      prerequisites: syllabus.prerequisites.slice(0, 50),
      catalog_university: opts.rules.id,
      catalog_code: course.code,
      catalog_source_url: syllabus.url,
      syllabus_version: `${version}${syllabus.retrieved_at ? ` · retrieved ${syllabus.retrieved_at}` : ""}`.slice(0, 120),
      section: opts.section?.trim() || null,
      enrollment_status: "in_progress",
    },
    scheme: { mode: "weighted", pass_percent: opts.rules.passPercent, scale: scaleFromRules(opts.rules), university_id: opts.rules.id, rounding: "none" },
    categories,
    assessments,
    check,
    warnings,
    needsConfirmation: syllabus.status !== "current" || !check.ok,
  };
}
