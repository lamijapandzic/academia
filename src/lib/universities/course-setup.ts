/**
 * Everything Academia can set up from a public syllabus beyond the grading
 * plan: the timetable of the sections the student picks, the teaching staff,
 * weekly topics as concepts, standard formulas and the textbook. Pure and
 * tested; `useImportCourse` turns the result into records.
 */
import type { InstructorRole, SessionKind } from "@/lib/domain/types";
import type { CatalogSection, CatalogStaff, CatalogSyllabus } from "./catalog";
import { formulasForCourse, type PackFormula } from "./formula-packs";

export type SectionKind = CatalogSection["kind"];
/** Chosen section number per kind; null = not attending that kind (or none published). */
export type SectionChoice = Partial<Record<SectionKind, string | null>>;

export const SECTION_KIND_LABEL: Record<SectionKind, string> = { lecture: "Lecture", tutorial: "Tutorial", lab: "Lab", seminar: "Seminar" };
const DAY_SHORT = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function sectionKinds(sections: CatalogSection[] | undefined): SectionKind[] {
  const order: SectionKind[] = ["lecture", "tutorial", "lab", "seminar"];
  return order.filter((k) => (sections ?? []).some((s) => s.kind === k));
}

/** Default choice: the first published section of each kind. */
export function defaultSectionChoice(sections: CatalogSection[] | undefined): SectionChoice {
  return Object.fromEntries(sectionKinds(sections).map((k) => [k, sections!.find((s) => s.kind === k)!.section]));
}

export function describeSection(s: CatalogSection): string {
  return s.slots.map((x) => `${DAY_SHORT[x.weekday]} ${x.start}–${x.end}${x.venue ? ` · ${x.venue}` : ""}`).join(" & ");
}

export function sectionLabel(choice: SectionChoice): string | null {
  const parts = (Object.entries(choice) as [SectionKind, string | null][]).filter(([, v]) => v).map(([k, v]) => `${SECTION_KIND_LABEL[k]} ${v}`);
  return parts.length ? parts.join(" · ").slice(0, 40) : null;
}

/** Pairs of slots in the chosen sections that overlap each other. */
export function clashes(sections: CatalogSection[]): string[] {
  const slots = sections.flatMap((s) => s.slots.map((x) => ({ ...x, label: `${SECTION_KIND_LABEL[s.kind]} ${s.section}` })));
  const out: string[] = [];
  for (let i = 0; i < slots.length; i++)
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i]!;
      const b = slots[j]!;
      if (a.weekday === b.weekday && a.start < b.end && b.start < a.end) out.push(`${a.label} and ${b.label} overlap on ${DAY_SHORT[a.weekday]}`);
    }
  return out;
}

const NOT_A_TOPIC = /midterm|final|exam|^(review|revision|recap)\b(?! of)|review (for|and|session)|preparation for|holiday|no class|no lecture|break|bayram|labor day|labour day|presentation|quiz|make-?up|recap|wrap[- ]?up|^week \d+$|^-$|^tba$|^introduction to (the )?course/i;

/** Weekly syllabus topics that are real subject matter (exam weeks, holidays and reviews removed, duplicates merged). */
export function conceptsFromTopics(topics: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of topics) {
    const t = raw.replace(/\s+/g, " ").replace(/^[\d.\s:-]+/, "").trim();
    if (t.length < 3 || NOT_A_TOPIC.test(t)) continue;
    const key = t.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(t.slice(0, 120));
  }
  return out.slice(0, 20);
}

function role(p: CatalogStaff): InstructorRole {
  if (p.role === "assistant") return "teaching_assistant";
  return /professor/i.test(p.title ?? "") ? "professor" : "lecturer";
}

export interface CourseSetupPlan {
  schedules: { kind: SessionKind; weekday: number; start_time: string; end_time: string; location: string | null }[];
  instructors: { name: string; role: InstructorRole; email: string | null; office: string | null; office_hours: string | null }[];
  concepts: string[];
  formulas: (PackFormula & { pack: string })[];
  textbooks: string[];
  room: string | null;
  section: string | null;
  warnings: string[];
}

export function planCourseSetup(title: string, syllabus: CatalogSyllabus, choice: SectionChoice, include: { schedule: boolean; staff: boolean; concepts: boolean; formulas: boolean }): CourseSetupPlan {
  const chosen = (syllabus.sections ?? []).filter((s) => choice[s.kind] && choice[s.kind] === s.section);
  const schedules = include.schedule
    ? chosen.flatMap((s) => s.slots.map((x) => ({ kind: s.kind as SessionKind, weekday: x.weekday, start_time: x.start, end_time: x.end, location: x.venue })))
    : [];
  const oh = syllabus.office_hours ?? [];
  const officeHours = oh.length ? oh.map((o) => `${o.day.slice(0, 3)} ${o.time}`).join(", ").slice(0, 200) : null;
  const office = oh.find((o) => o.office)?.office ?? null;
  const instructors = include.staff
    ? (syllabus.staff ?? []).map((p) => ({ name: p.name, role: role(p), email: p.email, office: p.role === "lecturer" ? office : null, office_hours: p.role === "lecturer" ? officeHours : null }))
    : [];
  const warnings: string[] = [];
  if (include.schedule && (syllabus.sections ?? []).length === 0) warnings.push("This syllabus doesn't publish a timetable — add your class times on the course's Schedule tab.");
  warnings.push(...clashes(chosen));
  if (syllabus.status === "historical" && include.schedule && schedules.length) warnings.push("The timetable is from an earlier semester and may have changed.");
  const lecture = chosen.find((s) => s.kind === "lecture");
  return {
    schedules,
    instructors,
    concepts: include.concepts ? conceptsFromTopics(syllabus.weekly_topics) : [],
    formulas: include.formulas ? formulasForCourse(title) : [],
    textbooks: (syllabus.textbooks ?? []).slice(0, 5),
    room: lecture?.slots[0]?.venue ?? null,
    section: sectionLabel(Object.fromEntries(chosen.map((s) => [s.kind, s.section]))),
    warnings,
  };
}
