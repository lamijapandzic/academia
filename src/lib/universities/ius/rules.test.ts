import { describe, expect, it } from "vitest";
import { IUS_RULES as R } from "./rules";
import {
  assumptionsInUse,
  applyRounding,
  bandForPercent,
  cumulativeSummary,
  honorsFor,
  latestValidAttempts,
  resolveGrade,
  standingFor,
  termSummary,
  type CourseAttempt,
} from "../academic-record";

const attempt = (id: string, extra: Partial<CourseAttempt> = {}): CourseAttempt => ({
  id,
  key: id,
  title: id,
  credits: 6,
  term_id: "t1",
  term_start: "2026-10-01",
  status: "completed",
  official_grade: null,
  percent: null,
  percent_final: true,
  ...extra,
});

describe("IUS grade boundaries", () => {
  const cases: [number, string, number, number][] = [
    [100, "A", 4.0, 10],
    [95, "A", 4.0, 10],
    [94.99, "A-", 3.7, 9],
    [85, "A-", 3.7, 9],
    [84, "B+", 3.3, 8],
    [80, "B+", 3.3, 8],
    [79.5, "B", 3.0, 8],
    [75, "B", 3.0, 8],
    [74, "B-", 2.7, 7],
    [70, "B-", 2.7, 7],
    [69, "C+", 2.3, 7],
    [65, "C+", 2.3, 7],
    [64.99, "C", 2.0, 6],
    [55, "C", 2.0, 6],
    [54.99, "E", 1.0, 5],
    [45, "E", 1.0, 5],
    [44.99, "F", 0, 5],
    [0, "F", 0, 5],
  ];
  it.each(cases)("%s%% → %s (%s, B&H %s)", (p, letter, coef, local) => {
    const { band } = bandForPercent(p, R);
    expect(band.letter).toBe(letter);
    expect(band.coefficient).toBe(coef);
    expect(band.local?.numeric).toBe(local);
  });

  it("covers 0–100 without gaps or overlaps and uses only official letters", () => {
    const sorted = [...R.scale].sort((a, b) => a.min - b.min);
    expect(sorted[0]!.min).toBe(0);
    expect(sorted.at(-1)!.max).toBe(100);
    for (let i = 1; i < sorted.length; i++) expect(sorted[i]!.min).toBe(sorted[i - 1]!.max + 1);
    expect(R.scale.map((b) => b.letter).sort()).toEqual(["A", "A-", "B", "B+", "B-", "C", "C+", "E", "F"].sort());
  });

  it("passes from 55 only (E is a failing grade with coefficient 1.0)", () => {
    expect(bandForPercent(55, R).band.passing).toBe(true);
    expect(bandForPercent(54.9, R).band.passing).toBe(false);
    expect(R.passPercent).toBe(55);
  });
});

describe("rounding", () => {
  it("defaults to no rounding because the official rule is unverified", () => {
    expect(R.rounding).toMatchObject({ mode: "none", verified: false });
    expect(bandForPercent(54.6, R).band.letter).toBe("E");
  });
  it("supports configurable half-up rounding", () => {
    expect(applyRounding(54.5, "half_up_integer")).toBe(55);
    expect(applyRounding(54.49, "half_up_integer")).toBe(54);
    expect(applyRounding(((19.25 + 8.2 + 10.8) / 60) * 100, "half_up_one_decimal")).toBe(63.8);
    expect(bandForPercent(54.5, R, "half_up_integer").band.letter).toBe("C");
  });
});

describe("grade resolution", () => {
  it("prefers the official grade, then calculated, then projected", () => {
    expect(resolveGrade(attempt("a", { official_grade: "B+", percent: 99 }), R)).toMatchObject({ letter: "B+", source: "official", coefficient: 3.3 });
    expect(resolveGrade(attempt("a", { percent: 72 }), R)).toMatchObject({ letter: "B-", source: "calculated" });
    expect(resolveGrade(attempt("a", { percent: 72, percent_final: false, status: "in_progress" }), R)).toMatchObject({ source: "projected" });
    expect(resolveGrade(attempt("a", { percent: 72 }), R, 96)).toMatchObject({ letter: "A", source: "hypothetical" });
  });

  it("never treats an ungraded course as zero", () => {
    expect(resolveGrade(attempt("a"), R)).toMatchObject({ letter: null, source: "none", countsInGpa: false });
    expect(resolveGrade(attempt("a", { percent: 0 }), R)).toMatchObject({ letter: "F", countsInGpa: true });
  });

  it("handles special grades", () => {
    expect(resolveGrade(attempt("a", { official_grade: "IP" }), R)).toMatchObject({ countsInGpa: false, earnsCredits: false });
    expect(resolveGrade(attempt("a", { official_grade: "S" }), R)).toMatchObject({ countsInGpa: false, earnsCredits: true, passed: true });
    expect(resolveGrade(attempt("a", { official_grade: "U" }), R)).toMatchObject({ countsInGpa: false, earnsCredits: false, passed: false });
    expect(resolveGrade(attempt("a", { status: "withdrawn", percent: 90 }), R)).toMatchObject({ letter: "W", countsInGpa: false });
    expect(resolveGrade(attempt("a", { official_grade: "N/A" }), R)).toMatchObject({ countsInGpa: true, coefficient: 0, earnsCredits: false });
    expect(resolveGrade(attempt("a", { official_grade: "na" }), R).letter).toBe("N/A");
    expect(R.specialGrades.find((s) => s.code === "N/A")?.verified).toBe(false);
  });
});

describe("GPA and credits", () => {
  it("is ECTS-weighted and separates registered, GPA and earned credits", () => {
    const list = [
      attempt("a", { official_grade: "A", credits: 6 }),
      attempt("b", { official_grade: "C", credits: 3 }),
      attempt("c", { official_grade: "E", credits: 6 }),
      attempt("d", { official_grade: "S", credits: 3 }),
      attempt("e", { status: "withdrawn", credits: 6 }),
      attempt("f", { credits: 6, status: "in_progress", percent_final: false }),
    ];
    const s = termSummary(list, "t1", R);
    expect(s.gpa).toBeCloseTo((4 * 6 + 2 * 3 + 1 * 6) / 15, 10);
    expect(s.gpaCredits).toBe(15);
    expect(s.registeredCredits).toBe(30);
    expect(s.earnedCredits).toBe(12); // A + C + S; E does not earn credits
    expect(s.ungraded).toBe(1);
  });

  it("can exclude projected grades", () => {
    const list = [attempt("a", { official_grade: "B", credits: 6 }), attempt("b", { percent: 98, percent_final: false, status: "in_progress", credits: 6 })];
    expect(termSummary(list, "t1", R).gpa).toBeCloseTo(3.5, 10);
    expect(termSummary(list, "t1", R).provisional).toBe(true);
    expect(termSummary(list, "t1", R, { includeProjected: false }).gpa).toBe(3);
  });
});

describe("CGPA with repeated courses", () => {
  const first = attempt("m1", { key: "MATH101", official_grade: "E", term_id: "t1", term_start: "2025-10-01" });
  const repeat = attempt("m2", { key: "MATH101", official_grade: "B", term_id: "t2", term_start: "2026-02-15" });
  const other = attempt("p1", { key: "CS103", official_grade: "A", term_id: "t1", term_start: "2025-10-01" });

  it("keeps only the latest valid attempt", () => {
    const s = cumulativeSummary([first, repeat, other], R);
    expect(s.gpa).toBeCloseTo((3 * 6 + 4 * 6) / 12, 10);
    expect(s.replacedAttempts).toBe(1);
    expect(s.earnedCredits).toBe(12);
    expect(s.registeredCredits).toBe(18);
  });

  it("a later withdrawal does not erase an earlier grade", () => {
    const w = attempt("m3", { key: "MATH101", status: "withdrawn", term_id: "t3", term_start: "2026-10-01" });
    expect(latestValidAttempts([repeat, w], R).map((a) => a.id)).toEqual(["m2"]);
  });

  it("failed credits are never counted as earned", () => {
    expect(cumulativeSummary([first], R).earnedCredits).toBe(0);
  });
});

describe("standing", () => {
  it.each([
    [0, "freshman", 48],
    [47.5, "freshman", 0.5],
    [48, "sophomore", 60],
    [108, "junior", 60],
    [167, "junior", 1],
    [168, "senior", 0],
    [240, "senior", 0],
  ])("%s ECTS → %s", (credits, key, toNext) => {
    const s = standingFor(credits, R);
    expect(s.current.key).toBe(key);
    expect(s.creditsToNext).toBe(toNext);
  });
});

describe("honours", () => {
  const term = (grades: [string, number][], termId = "t1") => grades.map(([g, c], i) => attempt(`${termId}-${i}`, { official_grade: g, credits: c, term_id: termId }));
  const evaluate = (list: CourseAttempt[]) => honorsFor(termSummary(list, "t1", R), cumulativeSummary(list, R), R);

  it("places 3.80+ on the Rector's list and 3.50–3.79 on the Dean's list", () => {
    expect(evaluate(term([["A", 6], ["A", 6], ["A", 6], ["A-", 6], ["A-", 6]]))).toMatchObject({ status: "eligible", list: { key: "rector" } }); // 3.88
    expect(evaluate(term([["A", 6], ["A-", 6], ["A-", 6], ["B+", 6], ["A-", 6]]))).toMatchObject({ status: "eligible", list: { key: "dean" } }); // 3.68
  });

  it("requires 30 completed ECTS, CGPA ≥ 2.00 and no F", () => {
    expect(evaluate(term([["A", 6], ["A", 6], ["A", 6], ["A", 6]]))).toMatchObject({ status: "not_eligible" });
    const withF = evaluate(term([["A", 6], ["A", 6], ["A", 6], ["A", 6], ["A", 6], ["F", 3]]));
    expect(withF.status).toBe("not_eligible");
    expect(withF.reasons.join(" ")).toMatch(/F grade/);
  });

  it("says eligibility is not yet confirmed when data is missing", () => {
    const list = [...term([["A", 6], ["A", 6], ["A", 6], ["A", 6]]), attempt("x", { credits: 6 })];
    expect(evaluate(list).status).toBe("not_confirmed");
  });
});

describe("unconfirmed rules are labelled as assumptions", () => {
  it("lists every unverified rule as an assumption", () => {
    for (const g of R.specialGrades.filter((s) => !s.verified)) expect(R.assumptions.some((a) => a.grade === g.code)).toBe(true);
    if (!R.rounding.verified) expect(R.assumptions.some((a) => a.key === "rounding")).toBe(true);
    expect(R.assumptions.find((a) => a.key === "na_coefficient")?.title).toMatch(/0\.0/);
  });
  it("reports the N/A assumption only when an N/A grade is in use", () => {
    expect(assumptionsInUse([attempt("a", { official_grade: "A" })], R)).toEqual([]);
    expect(assumptionsInUse([attempt("a", { official_grade: "A" }), attempt("b", { official_grade: "N/A" })], R).map((a) => a.key)).toEqual(["na_coefficient"]);
  });
});
