import { describe, expect, it } from "vitest";
import { matchCourse, proposedConflicts, reviewSyllabus, syllabusExtractionSchema, timetableExtractionSchema, type SyllabusExtraction } from "./ai-import";
import type { CourseSchedule } from "./types";

const base: SyllabusExtraction = {
  course: { name: "Calculus I", code: "MATH 101", credits: 6, credit_unit: "ECTS", description: null, learning_objectives: [], prerequisites: [], textbooks: [] },
  instructors: [],
  assessments: [
    { name: "Final", kind: "exam", weight_percent: 40, count: 1, due_date: null, min_required_percent: null },
    { name: "Midterm", kind: "midterm", weight_percent: 40, count: 1, due_date: "2026-12-10", min_required_percent: null },
    { name: "Quizzes", kind: "quiz", weight_percent: 20, count: 4, due_date: null, min_required_percent: null },
  ],
  pass_percent: 55,
  sessions: [{ course_hint: "MATH 101", kind: "lecture", weekday: 1, start_time: "09:00", end_time: "10:30", location: "A1" }],
  topics: [],
  notes: [],
};

describe("AI import review", () => {
  it("accepts a valid extraction and rejects malformed values", () => {
    expect(syllabusExtractionSchema.parse(base)).toEqual(base);
    expect(() => syllabusExtractionSchema.parse({ ...base, sessions: [{ ...base.sessions[0], start_time: "9am" }] })).toThrow();
    expect(() => timetableExtractionSchema.parse({ sessions: [{ ...base.sessions[0], weekday: 8 }], notes: [] })).toThrow();
  });

  it("is clean when weights total 100", () => {
    expect(reviewSyllabus(base, [], "s1")).toEqual([]);
  });

  it("flags weights, missing weights, duplicates and inverted times", () => {
    const x: SyllabusExtraction = {
      ...base,
      assessments: [{ ...base.assessments[0]!, weight_percent: 50 }, { ...base.assessments[1]!, weight_percent: null }],
      sessions: [{ ...base.sessions[0]!, start_time: "11:00", end_time: "10:00" }],
    };
    const msgs = reviewSyllabus(x, [{ id: "c1", name: "Calculus 1", code: "math101", semester_id: "s1" }], "s1").map((i) => `${i.level}: ${i.message}`);
    expect(msgs).toEqual([
      "warning: Assessment weights add up to 50%, not 100%.",
      "warning: 1 assessment(s) have no weight.",
      "warning: “Calculus 1” already exists in this semester — importing creates a second course.",
      "error: A lecture on day 1 ends before it starts.",
    ]);
  });

  it("matches timetable rows to courses by code, then name", () => {
    const courses = [
      { id: "c1", name: "Classical Mechanics", code: "PHY 201" },
      { id: "c2", name: "Data Structures", code: null },
    ];
    expect(matchCourse("phy201", courses)).toBe("c1");
    expect(matchCourse("PHY 201 (Lab)", courses)).toBe("c1");
    expect(matchCourse("data structures", courses)).toBe("c2");
    expect(matchCourse("Chemistry", courses)).toBeNull();
  });

  it("reports overlaps with the existing timetable", () => {
    const existing: CourseSchedule[] = [{ id: "s1", user_id: "u", course_id: "c1", kind: "lecture", weekday: 1, start_time: "10:00", end_time: "11:00", location: null, created_at: "", updated_at: "" }];
    const conflicts = proposedConflicts([{ course_id: "c2", kind: "lab", weekday: 1, start_time: "10:30", end_time: "12:00", location: null }], existing);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.overlapMinutes).toBe(30);
  });
});

describe("generated questions", () => {
  it("drops questions with inconsistent answer keys", async () => {
    const { validGeneratedQuestions } = await import("./ai-import");
    const base = { prompt: "p", choices: [], truth: null, value: null, tolerance: null, unit: null, accepted: [], explanation: "" };
    const qs = [
      { ...base, kind: "single_choice" as const, choices: [{ text: "a", correct: true }, { text: "b", correct: true }] },
      { ...base, kind: "single_choice" as const, choices: [{ text: "a", correct: true }, { text: "b", correct: false }] },
      { ...base, kind: "true_false" as const },
      { ...base, kind: "numeric" as const, value: 3 },
      { ...base, kind: "short_text" as const, accepted: ["x"] },
    ];
    expect(validGeneratedQuestions(qs).map((q) => q.kind)).toEqual(["single_choice", "numeric", "short_text"]);
  });
});
