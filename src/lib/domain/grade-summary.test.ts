import { describe, expect, it } from "vitest";
import { cumulativeGpa, passedCredits, semesterGpa, summarizeCourse } from "./grade-summary";
import { SCALE_PRESETS } from "./grades";
import type { Assessment, AssessmentCategory, Course, GradingScheme, Semester } from "./types";

const ts = "2026-01-01T00:00:00.000Z";
const us = SCALE_PRESETS.find((p) => p.id === "us_4")!;
const sem: Semester = { id: "s", user_id: "u", academic_year_id: null, name: "W", start_date: "2026-10-01", end_date: "2027-01-31", target_gpa: null, notes: null, is_archived: false, created_at: ts, updated_at: ts };
const course = (id: string, credits: number | null): Course => ({
  id, user_id: "u", semester_id: "s", name: id, code: null, description: null, credits, credit_unit: "ECTS", color: "sage", category: null, tags: [],
  room: null, learning_objectives: [], prerequisites: [], textbooks: [], target_grade: null, is_archived: false, position: 0, catalog_university: null, catalog_code: null, catalog_source_url: null, syllabus_version: null, section: null, enrollment_status: "in_progress", official_grade: null,  created_at: ts, updated_at: ts,
});
const scheme = (courseId: string, extra: Partial<GradingScheme> = {}): GradingScheme => ({
  id: `g-${courseId}`, user_id: "u", course_id: courseId, mode: "weighted", pass_percent: us.pass_percent, scale: us.scale, pass_fail: false, counts_toward_gpa: true, manual_final_percent: null, university_id: null, rounding: "none", created_at: ts, updated_at: ts, ...extra,
});
const cat = (courseId: string): AssessmentCategory => ({ id: `c-${courseId}`, user_id: "u", course_id: courseId, name: "All", weight: 100, drop_lowest: 0, is_bonus: false, position: 0, created_at: ts, updated_at: ts });
const item = (courseId: string, n: number, earned: number | null): Assessment => ({
  id: `a-${courseId}-${n}`, user_id: "u", course_id: courseId, category_id: `c-${courseId}`, name: "x", kind: "exam", max_points: 100, earned_points: earned,
  status: earned == null ? "pending" : "graded", due_date: null, due_time: null, min_required_percent: null, location: null, notes: null, position: n, replaces_assessment_id: null, created_at: ts, updated_at: ts,
});

describe("course summaries and GPA", () => {
  const a = course("a", 6);
  const b = course("b", 3);
  const c = course("c", 5);
  const cats = [cat("a"), cat("b"), cat("c")];
  const items = [item("a", 1, 95), item("b", 1, 84), item("b", 2, null), item("c", 1, 99)];
  const summaries = [
    summarizeCourse(a, scheme("a"), cats, items),
    summarizeCourse(b, scheme("b"), cats, items),
    summarizeCourse(c, scheme("c", { pass_fail: true }), cats, items),
  ];

  it("labels final and in-progress grades", () => {
    expect(summaries[0]).toMatchObject({ display_kind: "final", display_percent: 95, passing: true });
    expect(summaries[0]!.band?.label).toBe("A");
    expect(summaries[1]).toMatchObject({ display_kind: "current", display_percent: 84 });
    expect(summaries[2]!.gpa_eligible).toBe(false);
  });

  it("computes a provisional credit-weighted semester GPA", () => {
    const r = semesterGpa(sem, summaries);
    expect(r.gpa.gpa).toBeCloseTo((6 * 4 + 3 * 3) / 9, 10);
    expect(r.provisional).toBe(true);
    expect(cumulativeGpa(summaries).credits_counted).toBe(9);
  });

  it("uses a manual final grade when entered", () => {
    const s = summarizeCourse(course("d", 4), scheme("d", { manual_final_percent: 61 }), [], []);
    expect(s).toMatchObject({ display_kind: "final", display_percent: 61 });
    expect(s.band?.label).toBe("D−");
  });

  it("counts passed credits only for finished courses", () => {
    expect(passedCredits(summaries, null)).toBe(6 + 5);
  });

  it("courses without a scheme have no letter or pass state", () => {
    const s = summarizeCourse(course("e", 3), null, cats, []);
    expect(s).toMatchObject({ band: null, passing: null, gpa_eligible: false, display_kind: "none" });
  });
});

describe("IUS preset and rounding", () => {
  it("the IUS preset matches the university adapter exactly", async () => {
    const { SCALE_PRESETS } = await import("./grades");
    const { IUS_RULES } = await import("@/lib/universities/ius/rules");
    const { scaleFromRules } = await import("@/lib/universities/registry");
    expect(SCALE_PRESETS.find((p) => p.id === "ius")!.scale).toEqual(scaleFromRules(IUS_RULES));
  });

  it("applies the scheme's rounding before choosing the grade", async () => {
    const { SCALE_PRESETS } = await import("./grades");
    const ius = SCALE_PRESETS.find((p) => p.id === "ius")!;
    const s = (rounding: GradingScheme["rounding"]) =>
      summarizeCourse(course("r", 6), scheme("r", { scale: ius.scale, pass_percent: 55, rounding }), [cat("r")], [item("r", 1, 54.5)]);
    expect(s("none")).toMatchObject({ passing: false });
    expect(s("none").band?.label).toBe("E");
    expect(s("half_up_integer")).toMatchObject({ passing: true });
    expect(s("half_up_integer").band?.label).toBe("C");
  });
});
