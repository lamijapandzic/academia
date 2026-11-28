import { describe, expect, it } from "vitest";
import {
  bandFor,
  checkWeights,
  computeCourseGrade,
  computeGpa,
  isPassing,
  rankImpact,
  requiredFutureGpa,
  requiredForTarget,
  requiredOnAssessment,
  SCALE_PRESETS,
  type AssessmentLike,
  type CategoryLike,
} from "./grades";
import { daysBetween } from "./time";

const cat = (id: string, weight: number, extra: Partial<CategoryLike> = {}): CategoryLike => ({ id, name: id, weight, drop_lowest: 0, is_bonus: false, ...extra });
const graded = (id: string, category_id: string, earned: number, max = 100, extra: Partial<AssessmentLike> = {}): AssessmentLike => ({
  id,
  category_id,
  name: id,
  max_points: max,
  earned_points: earned,
  status: "graded",
  min_required_percent: null,
  ...extra,
});
const pending = (id: string, category_id: string, max = 100, extra: Partial<AssessmentLike> = {}): AssessmentLike => ({
  id,
  category_id,
  name: id,
  max_points: max,
  earned_points: null,
  status: "pending",
  min_required_percent: null,
  ...extra,
});
const W = { mode: "weighted" as const };
const P = { mode: "points" as const };

describe("the specification's worked example", () => {
  const categories = [cat("midterm", 35), cat("quizzes", 10), cat("assignments", 15), cat("final", 40)];
  const assessments = [graded("m", "midterm", 55), graded("q", "quizzes", 82), graded("a", "assignments", 72), pending("f", "final")];
  const g = computeCourseGrade(W, categories, assessments);

  it("separates banked course points from the average of completed work", () => {
    expect(g.earned_points).toBeCloseTo(38.25, 10);
    expect(g.banked_percent).toBeCloseTo(38.25, 10);
    expect(g.current_percent).toBeCloseTo(63.75, 10); // 38.25 / 60
    expect(g.graded_weight).toBeCloseTo(60, 10);
    expect(g.remaining_weight).toBeCloseTo(40, 10);
  });

  it("computes the bounds", () => {
    expect(g.min_possible_percent).toBeCloseTo(38.25, 10);
    expect(g.max_possible_percent).toBeCloseTo(78.25, 10);
    expect(g.final_percent).toBeNull();
    expect(g.warnings).toEqual([]);
  });

  it("finds the exact final-exam score for a 70% target", () => {
    const r = requiredForTarget(g, 70);
    expect(r.status).toBe("achievable");
    expect(r.required_percent).toBeCloseTo(79.375, 10);
  });

  it("reports unreachable and secured targets", () => {
    expect(requiredForTarget(g, 80).status).toBe("unreachable"); // needs 104.375%
    expect(requiredForTarget(g, 30).status).toBe("secured");
    expect(requiredForTarget(g, 30).required_percent).toBe(0);
  });

  it("solves for a single assessment", () => {
    expect(requiredOnAssessment(W, categories, assessments, "f", 70)?.required_percent).toBeCloseTo(79.375, 10);
  });

  it("projects at the current average", () => {
    expect(g.projected_percent).toBeCloseTo(38.25 + 0.4 * 63.75, 10);
  });
});

describe("points inside a category", () => {
  it("weights assessments by their maximum points", () => {
    const g = computeCourseGrade(W, [cat("hw", 100)], [graded("a", "hw", 10, 10), graded("b", "hw", 0, 30)]);
    expect(g.current_percent).toBeCloseTo(25, 10); // 10 / 40
    const a = g.assessments.find((x) => x.id === "a")!;
    expect(a.effective_weight).toBeCloseTo(25, 10);
  });
});

describe("points-based schemes", () => {
  it("ignores category weights and uses total points", () => {
    const cats = [cat("x", 90), cat("y", 10)];
    const g = computeCourseGrade(P, cats, [graded("a", "x", 40, 50), graded("b", "y", 20, 50), pending("c", "y", 100)]);
    expect(g.total_weight).toBe(100);
    expect(g.earned_points).toBeCloseTo(30, 10); // 60 of 200 points
    expect(g.remaining_weight).toBeCloseTo(50, 10);
    expect(requiredForTarget(g, 50).required_percent).toBeCloseTo(40, 10);
  });
});

describe("percent and points entry are equivalent", () => {
  it("gives the same grade for 17/20 and 85/100", () => {
    const a = computeCourseGrade(W, [cat("c", 100)], [graded("x", "c", 17, 20)]);
    const b = computeCourseGrade(W, [cat("c", 100)], [graded("x", "c", 85, 100)]);
    expect(a.current_percent).toBeCloseTo(b.current_percent!, 10);
  });
});

describe("excused assessments", () => {
  it("redistribute weight within the category", () => {
    const g = computeCourseGrade(W, [cat("q", 100)], [graded("a", "q", 80), { ...pending("b", "q"), status: "excused" }]);
    expect(g.final_percent).toBeCloseTo(80, 10);
    expect(g.remaining_weight).toBe(0);
  });

  it("drop a fully excused category out of the course total", () => {
    const g = computeCourseGrade(W, [cat("a", 50), cat("b", 50)], [graded("x", "a", 70), { ...pending("y", "b"), status: "excused" }]);
    expect(g.total_weight).toBe(50);
    expect(g.final_percent).toBeCloseTo(70, 10);
  });
});

describe("drop lowest", () => {
  const quizzes = [cat("q", 100, { drop_lowest: 1 })];

  it("drops the lowest graded result", () => {
    const g = computeCourseGrade(W, quizzes, [graded("a", "q", 40), graded("b", "q", 90), graded("c", "q", 80)]);
    expect(g.final_percent).toBeCloseTo(85, 10);
    expect(g.assessments.find((x) => x.id === "a")!.dropped).toBe(true);
  });

  it("keeps at least one graded result", () => {
    const g = computeCourseGrade(W, quizzes, [graded("a", "q", 40), pending("b", "q")]);
    expect(g.assessments.some((x) => x.dropped)).toBe(false);
    expect(g.current_percent).toBeCloseTo(40, 10);
  });

  it("never drops more than requested", () => {
    const g = computeCourseGrade(W, [cat("q", 100, { drop_lowest: 2 })], [graded("a", "q", 10), graded("b", "q", 20), graded("c", "q", 30), graded("d", "q", 90)]);
    expect(g.assessments.filter((x) => x.dropped).map((x) => x.id)).toEqual(["a", "b"]);
    expect(g.final_percent).toBeCloseTo(60, 10);
  });
});

describe("bonus", () => {
  it("adds on top without raising the denominator", () => {
    const g = computeCourseGrade(W, [cat("main", 100), cat("extra", 5, { is_bonus: true })], [graded("m", "main", 80), graded("b", "extra", 100)]);
    expect(g.total_weight).toBe(100);
    expect(g.final_percent).toBeCloseTo(85, 10);
  });

  it("counts remaining bonus toward the reachable maximum", () => {
    const g = computeCourseGrade(W, [cat("main", 100), cat("extra", 5, { is_bonus: true })], [graded("m", "main", 50, 100), pending("x", "main"), pending("b", "extra")]);
    // 25 banked, 50 remaining, 5 bonus remaining
    expect(g.max_possible_percent).toBeCloseTo(80, 10);
    const r = requiredForTarget(g, 77);
    expect(r.required_percent).toBeCloseTo(104, 10);
    expect(r.required_percent_with_bonus).toBeCloseTo(94, 10);
    expect(r.status).toBe("achievable");
  });
});

describe("categories without assessments", () => {
  it("count as remaining weight", () => {
    const g = computeCourseGrade(W, [cat("hw", 40), cat("exam", 60)], [graded("h", "hw", 100)]);
    expect(g.remaining_weight).toBe(60);
    expect(requiredForTarget(g, 70).required_percent).toBeCloseTo(50, 10);
  });
});

describe("weights that do not sum to 100", () => {
  it("normalise and warn", () => {
    const g = computeCourseGrade(W, [cat("a", 30), cat("b", 30)], [graded("x", "a", 100), graded("y", "b", 50)]);
    expect(g.warnings).toContain("weights_not_100");
    expect(g.final_percent).toBeCloseTo(75, 10);
  });
});

describe("minimum requirements", () => {
  const cats = [cat("work", 50), cat("exam", 50)];
  it("fail the course even when the overall grade passes", () => {
    const g = computeCourseGrade(W, cats, [graded("w", "work", 100), graded("e", "exam", 30, 100, { min_required_percent: 40 })]);
    expect(g.final_percent).toBeCloseTo(65, 10);
    expect(g.minimums[0]?.status).toBe("failed");
    expect(isPassing(g.final_percent, g, 50)).toBe(false);
  });

  it("are pending until graded and met at the boundary", () => {
    const p = computeCourseGrade(W, cats, [graded("w", "work", 100), pending("e", "exam", 100, { min_required_percent: 40 })]);
    expect(p.minimums[0]?.status).toBe("pending");
    const m = computeCourseGrade(W, cats, [graded("w", "work", 100), graded("e", "exam", 40, 100, { min_required_percent: 40 })]);
    expect(m.minimums[0]?.status).toBe("met");
  });
});

describe("simulation overrides", () => {
  const cats = [cat("a", 50), cat("b", 50)];
  const list = [graded("x", "a", 60), pending("y", "b")];

  it("apply only to pending assessments", () => {
    const g = computeCourseGrade(W, cats, list, { y: 90, x: 0 });
    expect(g.final_percent).toBeCloseTo(75, 10);
    expect(g.assessments.find((a) => a.id === "y")!.simulated).toBe(true);
    expect(g.assessments.find((a) => a.id === "x")!.simulated).toBe(false);
  });

  it("do not mutate inputs", () => {
    const copy = JSON.parse(JSON.stringify(list));
    computeCourseGrade(W, cats, list, { y: 90 });
    expect(list).toEqual(copy);
  });

  it("solve for one assessment while holding others", () => {
    const cats3 = [cat("a", 40), cat("b", 30), cat("c", 30)];
    const items = [graded("x", "a", 50), pending("y", "b"), pending("z", "c")];
    // Target 60: 20 banked + y(30%)·0.8 = 24 → need 16 from z(30) → 53.33%
    const r = requiredOnAssessment(W, cats3, items, "z", 60, { y: 80 });
    expect(r?.required_percent).toBeCloseTo(53.333333, 5);
    // Unspecified pending assessments are assumed 0.
    expect(requiredOnAssessment(W, cats3, items, "z", 60)?.required_percent).toBeCloseTo(133.333333, 5);
  });
});

describe("edge cases", () => {
  it("handles an empty course", () => {
    const g = computeCourseGrade(W, [], []);
    expect(g.current_percent).toBeNull();
    expect(g.final_percent).toBeNull();
    expect(g.warnings).toEqual(expect.arrayContaining(["no_categories", "no_assessments"]));
  });

  it("reports achieved and missed when nothing remains", () => {
    const g = computeCourseGrade(W, [cat("a", 100)], [graded("x", "a", 70)]);
    expect(requiredForTarget(g, 70).status).toBe("achieved");
    expect(requiredForTarget(g, 70.01).status).toBe("missed");
  });
});

describe("scales", () => {
  const us = SCALE_PRESETS.find((p) => p.id === "us_4")!.scale;
  const bih = SCALE_PRESETS.find((p) => p.id === "bih_10")!.scale;

  it("maps boundaries inclusively", () => {
    expect(bandFor(93, us)?.label).toBe("A");
    expect(bandFor(92.99, us)?.label).toBe("A−");
    expect(bandFor(0, us)?.label).toBe("F");
    expect(bandFor(55, bih)?.label).toBe("6");
    expect(bandFor(54.9, bih)?.points).toBeNull();
    expect(bandFor(null, us)).toBeNull();
    expect(bandFor(80, [])).toBeNull();
  });

  it("presets are ordered and complete", () => {
    for (const p of SCALE_PRESETS) {
      if (p.scale.length) expect(Math.min(...p.scale.map((b) => b.min_percent))).toBe(0);
    }
  });
});

describe("GPA", () => {
  it("is credit-weighted and skips pass/fail and unknown points", () => {
    const r = computeGpa([
      { credits: 6, points: 4, counts: true },
      { credits: 3, points: 2, counts: true },
      { credits: 5, points: 4, counts: false },
      { credits: 4, points: null, counts: true },
    ]);
    expect(r.gpa).toBeCloseTo(10 / 3, 10);
    expect(r.credits_counted).toBe(9);
    expect(r.courses_counted).toBe(2);
  });

  it("falls back to an unweighted mean without credits", () => {
    const r = computeGpa([
      { credits: null, points: 9, counts: true },
      { credits: 0, points: 7, counts: true },
    ]);
    expect(r.gpa).toBeNull();
    expect(r.unweighted).toBe(8);
  });

  it("computes the GPA needed in future credits", () => {
    const current = computeGpa([{ credits: 30, points: 3, counts: true }]);
    expect(requiredFutureGpa(current, 3.5, 30)).toBeCloseTo(4, 10);
    expect(requiredFutureGpa(current, 3.5, 0)).toBeNull();
  });
});

describe("impact ranking", () => {
  it("puts minimum-score assessments first, then heavier ones", () => {
    const cats = [cat("hw", 20), cat("mid", 30), cat("final", 50)];
    const list = [pending("h", "hw", 100, { due_date: "2026-12-01" }), pending("m", "mid", 100, { due_date: "2026-12-20" }), pending("f", "final", 100, { min_required_percent: 40 })];
    const g = computeCourseGrade(W, cats, list);
    const ranked = rankImpact(g, list, "2026-11-28", daysBetween);
    expect(ranked.map((r) => r.assessment_id)).toEqual(["f", "m", "h"]);
    expect(ranked[0]!.points_per_10).toBeCloseTo(5, 10);
    expect(ranked[2]!.reasons.join(" ")).toMatch(/Due in 3 days/);
  });
});


describe("makeup exams", () => {
  const cats = [cat("work", 60), cat("final", 40)];
  const final = pending("final", "final");
  const makeup = (earned: number | null): AssessmentLike => ({ ...pending("mk", "final"), name: "Makeup", earned_points: earned, status: earned == null ? "pending" : "graded", replaces_assessment_id: "final" });

  it("replaces the final exam once graded and carries no weight of its own", () => {
    const g = computeCourseGrade(W, cats, [graded("w", "work", 70), { ...final, status: "graded", earned_points: 20 }, makeup(80)]);
    expect(g.final_percent).toBeCloseTo(0.6 * 70 + 0.4 * 80, 10);
    expect(g.assessments.find((a) => a.id === "mk")).toMatchObject({ effective_weight: 0, makeup_for: "final" });
    expect(g.assessments.find((a) => a.id === "final")?.replaced_by).toBe("mk");
  });

  it("is ignored until it is graded", () => {
    const g = computeCourseGrade(W, cats, [graded("w", "work", 70), final, makeup(null)]);
    expect(g.remaining_weight).toBe(40);
    expect(g.total_weight).toBe(100);
  });

  it("can be simulated", () => {
    const g = computeCourseGrade(W, cats, [graded("w", "work", 70), { ...final, status: "graded", earned_points: 10 }, makeup(null)], { mk: 90 });
    expect(g.final_percent).toBeCloseTo(42 + 36, 10);
  });
});

describe("multiple quizzes in one category", () => {
  it("share the category weight instead of multiplying it", () => {
    // Quizzes worth 20% in total, three quizzes: each is 6.67%, not 20%.
    const g = computeCourseGrade(W, [cat("q", 20), cat("rest", 80)], [graded("q1", "q", 10, 10), graded("q2", "q", 5, 10), pending("q3", "q", 10), graded("r", "rest", 50)]);
    expect(g.total_weight).toBe(100);
    expect(g.assessments.find((a) => a.id === "q1")!.effective_weight).toBeCloseTo(20 / 3, 10);
    expect(g.earned_points).toBeCloseTo((20 / 3) * 1 + (20 / 3) * 0.5 + 40, 10);
  });

  it("supports explicit zero distinct from pending", () => {
    const zero = computeCourseGrade(W, [cat("q", 100)], [graded("q1", "q", 0, 10), pending("q2", "q", 10)]);
    expect(zero.current_percent).toBe(0);
    expect(zero.remaining_weight).toBeCloseTo(50, 10);
    const none = computeCourseGrade(W, [cat("q", 100)], [pending("q1", "q", 10), pending("q2", "q", 10)]);
    expect(none.current_percent).toBeNull();
  });

  it("handles decimal scores", () => {
    const g = computeCourseGrade(W, [cat("e", 100)], [graded("x", "e", 37.75, 40)]);
    expect(g.final_percent).toBeCloseTo(94.375, 10);
  });
});

describe("checkWeights", () => {
  it("accepts valid templates and rejects invalid ones", () => {
    expect(checkWeights([{ name: "Midterm", weight: 40 }, { name: "Final", weight: 40 }, { name: "Quizzes", weight: 20, quantity: 3 }]).ok).toBe(true);
    expect(checkWeights([{ name: "Midterm", weight: 40 }, { name: "Final", weight: 40 }]).problems[0]).toMatch(/80%/);
    expect(checkWeights([{ name: "X", weight: -5 }, { name: "Y", weight: 105 }]).ok).toBe(false);
    expect(checkWeights([{ name: "Q", weight: 100, quantity: 0 }]).ok).toBe(false);
    expect(checkWeights([]).ok).toBe(false);
  });
});
