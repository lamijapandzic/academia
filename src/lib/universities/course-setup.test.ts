import { describe, expect, it } from "vitest";
import type { CatalogSyllabus } from "./catalog";
import { clashes, conceptsFromTopics, defaultSectionChoice, planCourseSetup, sectionLabel } from "./course-setup";

const syllabus: CatalogSyllabus = {
  slug: "math101-calculus-i",
  url: "https://ecampus.ius.edu.ba/syllabus/math101-calculus-i",
  academic_year: "2026/2027",
  semester: "Fall",
  retrieved_at: "2026-11-28",
  status: "current",
  components: [],
  prerequisites: [],
  weekly_hours: "3 Teaching + 2 Practice",
  learning_outcomes: [],
  weekly_topics: ["Introduction to the course", "Limits", "Derivatives", "Derivatives", "Midterm Exam", "Integrals", "Kurban Bayram (no class)", "Review for final"],
  sections: [
    { kind: "lecture", section: "1", slots: [{ weekday: 3, start: "09:00", end: "11:50", venue: "A F2.14" }] },
    { kind: "lecture", section: "2", slots: [{ weekday: 1, start: "09:00", end: "11:50", venue: "B F2.16" }] },
    { kind: "tutorial", section: "1", slots: [{ weekday: 5, start: "18:00", end: "19:50", venue: "B F2.15" }] },
    { kind: "tutorial", section: "3", slots: [{ weekday: 3, start: "10:00", end: "10:50", venue: "A F2.14" }] },
  ],
  staff: [
    { name: "Ada Lovelace", role: "lecturer", title: "Full Professor Dr.", email: "ada@ius.edu.ba" },
    { name: "Alan Turing", role: "assistant", title: null, email: null },
  ],
  office_hours: [{ day: "Monday", time: "12:00–14:00", office: "A F1.32" }],
  textbooks: ["Thomas' Calculus"],
};

const all = { schedule: true, staff: true, concepts: true, formulas: true };

describe("course setup from a syllabus", () => {
  it("defaults to the first section of each kind", () => {
    expect(defaultSectionChoice(syllabus.sections)).toEqual({ lecture: "1", tutorial: "1" });
  });

  it("creates the timetable of the chosen sections only", () => {
    const plan = planCourseSetup("Calculus I", syllabus, { lecture: "2", tutorial: "1" }, all);
    expect(plan.schedules).toEqual([
      { kind: "lecture", weekday: 1, start_time: "09:00", end_time: "11:50", location: "B F2.16" },
      { kind: "tutorial", weekday: 5, start_time: "18:00", end_time: "19:50", location: "B F2.15" },
    ]);
    expect(plan.section).toBe("Lecture 2 · Tutorial 1");
    expect(plan.room).toBe("B F2.16");
  });

  it("adds lecturer (with office hours) and assistant", () => {
    const plan = planCourseSetup("Calculus I", syllabus, {}, all);
    expect(plan.instructors).toEqual([
      { name: "Ada Lovelace", role: "professor", email: "ada@ius.edu.ba", office: "A F1.32", office_hours: "Mon 12:00–14:00" },
      { name: "Alan Turing", role: "teaching_assistant", email: null, office: null, office_hours: null },
    ]);
  });

  it("turns weekly topics into concepts without exams, holidays or duplicates", () => {
    expect(conceptsFromTopics(syllabus.weekly_topics)).toEqual(["Limits", "Derivatives", "Integrals"]);
  });

  it("adds standard formulas for the subject", () => {
    const plan = planCourseSetup("Calculus I", syllabus, {}, all);
    expect(plan.formulas.map((f) => f.name)).toContain("Chain rule");
    expect(planCourseSetup("Constitutional Law I", syllabus, {}, all).formulas).toEqual([]);
  });

  it("warns about clashing sections and respects opt-outs", () => {
    const plan = planCourseSetup("Calculus I", syllabus, { lecture: "1", tutorial: "3" }, all);
    expect(plan.warnings).toContain("Lecture 1 and Tutorial 3 overlap on Wed");
    const none = planCourseSetup("Calculus I", syllabus, { lecture: "1" }, { schedule: false, staff: false, concepts: false, formulas: false });
    expect(none.schedules).toEqual([]);
    expect(none.instructors).toEqual([]);
    expect(none.concepts).toEqual([]);
    expect(none.formulas).toEqual([]);
  });

  it("labels sections and detects clashes", () => {
    expect(sectionLabel({ lecture: "2", tutorial: null })).toBe("Lecture 2");
    expect(clashes([syllabus.sections![0]!, syllabus.sections![2]!])).toEqual([]);
  });

  it("warns when no timetable is published", () => {
    expect(planCourseSetup("Calculus I", { ...syllabus, sections: [] }, {}, all).warnings[0]).toMatch(/doesn't publish a timetable/);
  });
});
