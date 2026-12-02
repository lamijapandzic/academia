import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { curriculumSemesterFor, itemName, kindForComponent, planImport, searchCatalog, type CatalogSyllabus } from "./catalog";
import { IUS_RULES } from "./ius/rules";
import { IUS_SYLLABUS_URL, parseIusSyllabus } from "./ius/syllabus-parser";

const syllabus = (extra: Partial<CatalogSyllabus> = {}): CatalogSyllabus => ({
  slug: "math101-calculus-i",
  url: "https://ecampus.ius.edu.ba/syllabus/math101-calculus-i",
  academic_year: "2026/2027",
  semester: "Fall",
  retrieved_at: "2026-11-28",
  status: "current",
  components: [
    { name: "Final Exam", weight: 40, quantity: 1 },
    { name: "Midterm exam", weight: 40, quantity: 1 },
    { name: "Quizzes", weight: 20, quantity: 3 },
  ],
  prerequisites: [],
  weekly_hours: "3 + 2",
  learning_outcomes: ["Compute derivatives"],
  weekly_topics: [],
  ...extra,
});
const opts = { semester_id: "s", color: "sage" as const, rules: IUS_RULES };

describe("planImport", () => {
  it("keeps category weights and splits multi-item components", () => {
    const p = planImport({ code: "MATH101", title: "Calculus I", ects: 6 }, syllabus(), opts);
    expect(p.categories.map((c) => [c.name, c.weight])).toEqual([["Final Exam", 40], ["Midterm exam", 40], ["Quizzes", 20]]);
    expect(p.assessments.filter((a) => a.categoryKey === 2).map((a) => a.name)).toEqual(["Quiz 1", "Quiz 2", "Quiz 3"]);
    expect(p.categories.reduce((s, c) => s + c.weight, 0)).toBe(100);
    expect(p.needsConfirmation).toBe(false);
    expect(p.scheme).toMatchObject({ pass_percent: 55, university_id: "ius", rounding: "none" });
    expect(p.scheme.scale.find((b) => b.label === "C")).toMatchObject({ min_percent: 55, points: 2, local: "6 (E)" });
    expect(p.course).toMatchObject({ catalog_code: "MATH101", syllabus_version: "2026-2027 Fall · retrieved 2026-11-28", credits: 6 });
  });

  it("requires confirmation for historical or incomplete syllabi", () => {
    const hist = planImport({ code: "MATH201", title: "Linear Algebra", ects: 6 }, syllabus({ status: "historical", academic_year: "2025/2026" }), opts);
    expect(hist.needsConfirmation).toBe(true);
    expect(hist.warnings[0]).toMatch(/2025\/2026/);
    const inc = planImport({ code: "X", title: "X", ects: null }, syllabus({ status: "incomplete", components: [{ name: "Final Exam", weight: 40, quantity: 1 }] }), opts);
    expect(inc.needsConfirmation).toBe(true);
    expect(inc.warnings.join(" ")).toMatch(/40%/);
    expect(inc.warnings.join(" ")).toMatch(/ECTS/);
  });

  it("names individual items sensibly", () => {
    expect(itemName("Quizzes")).toBe("Quiz");
    expect(itemName("Labs")).toBe("Lab");
    expect(itemName("Activities")).toBe("Activity");
    expect(itemName("Assignments + Quizzes")).toBe("Assignments + Quizzes");
    expect(itemName("Class")).toBe("Class");
  });

  it("maps component names to assessment kinds", () => {
    expect(kindForComponent("Midterm exam")).toBe("midterm");
    expect(kindForComponent("Final Exam")).toBe("exam");
    expect(kindForComponent("Quizzes")).toBe("quiz");
    expect(kindForComponent("Project and Presentation")).toBe("presentation");
    expect(kindForComponent("Attendance")).toBe("participation");
  });
});

describe("catalog search and curriculum semester", () => {
  const courses = [
    { code: "MATH101", title: "Calculus I", ects: 6, unit: "Mathematics", syllabi: [] },
    { code: "ELIT100", title: "Academic English and Effective Communication", ects: 6, unit: "English", syllabi: [] },
  ];
  it("matches codes with or without spaces and titles", () => {
    expect(searchCatalog(courses, "math 101").map((c) => c.code)).toEqual(["MATH101"]);
    expect(searchCatalog(courses, "academic english").map((c) => c.code)).toEqual(["ELIT100"]);
    expect(searchCatalog(courses, "", { unit: "English" })).toHaveLength(1);
  });
  it("derives the curriculum semester from intake year and term", () => {
    expect(curriculumSemesterFor(2026, "2026-10-01")).toBe(1);
    expect(curriculumSemesterFor(2026, "2027-02-20")).toBe(2);
    expect(curriculumSemesterFor(2025, "2026-10-01")).toBe(3);
    expect(curriculumSemesterFor(2023, "2027-02-20")).toBe(8);
  });
});

describe("parseIusSyllabus", () => {
  const html = readFileSync(path.join(import.meta.dirname, "__fixtures__", "ius-syllabus.html"), "utf8");
  const p = parseIusSyllabus(html);
  it("extracts identity, credits, term and prerequisites", () => {
    expect(p).toMatchObject({ code: "TEST101", title: "Sample Course", ects: 6, academic_year: "2026/2027", semester: "Fall" });
    expect(p.prerequisites).toEqual(["MATH101", "CS103"]);
  });
  it("extracts components with quantities and validates weights", () => {
    expect(p.components).toEqual([
      { name: "Final Exam", weight: 40, quantity: 1 },
      { name: "Midterm exam", weight: 40, quantity: 1 },
      { name: "Assignments + Quizzes", weight: 20, quantity: 3 },
    ]);
    expect(p.problems).toEqual([]);
  });
  it("ignores commented-out template content", () => {
    expect(p.learning_outcomes).toEqual(["Explain limits & continuity.", "Compute derivatives."]);
    expect(p.weekly_topics).toEqual(["Functions", "Limits"]);
  });
  it("flags missing data", () => {
    expect(parseIusSyllabus("<html><title>Nothing</title></html>").problems.length).toBeGreaterThan(1);
  });
  it("only accepts E-Campus syllabus URLs", () => {
    expect(IUS_SYLLABUS_URL.test("https://ecampus.ius.edu.ba/syllabus/math101-calculus-i")).toBe(true);
    expect(IUS_SYLLABUS_URL.test("https://ecampus.ius.edu.ba/user/login")).toBe(false);
    expect(IUS_SYLLABUS_URL.test("https://evil.example/syllabus/x")).toBe(false);
    expect(IUS_SYLLABUS_URL.test("http://ecampus.ius.edu.ba/syllabus/x")).toBe(false);
  });
});

describe("published catalog snapshot", () => {
  const snap = JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "..", "..", "public", "data", "ius", "catalog.json"), "utf8"));
  it("has source URLs and statuses on every syllabus, and current ones total 100%", () => {
    for (const c of snap.courses) {
      for (const s of c.syllabi) {
        expect(s.url).toMatch(/^https:\/\/ecampus\.ius\.edu\.ba\/syllabus\//);
        if (s.status === "current") {
          expect(s.retrieved_at).toBeTruthy();
          expect(Math.abs(s.components.reduce((t: number, x: { weight: number }) => t + x.weight, 0) - 100)).toBeLessThan(0.01);
        }
      }
    }
  });
  // Templates named in the integration spec, checked against the official syllabi (retrieved 2026-11-28).
  const latest = (code: string) => snap.courses.find((c: { code: string }) => c.code === code)?.syllabi[0] as CatalogSyllabus | undefined;
  const weights = (s: CatalogSyllabus | undefined) => (s?.components ?? []).map((c) => [c.name, c.weight, c.quantity]);
  it("matches the official ELIT100, MATH101 and ENS101 2026/2027 syllabi", () => {
    expect(latest("ELIT100")?.status).toBe("current");
    expect(weights(latest("ELIT100"))).toEqual(expect.arrayContaining([["Final Exam", 30, 1], ["Midterm Exam", 30, 1], ["Project and Presentation", 20, 1], ["Quizzes", 20, 3]]));
    expect(latest("MATH101")?.status).toBe("current");
    expect(weights(latest("MATH101"))).toEqual(expect.arrayContaining([["Final Exam", 40, 1], ["Midterm exam", 40, 1], ["Assignments + Quizzes", 20, 1]]));
    expect(latest("ENS101")?.status).toBe("current");
  });
  it("uses the official CULT101 weights and marks MATH201 as historical", () => {
    expect(weights(latest("CULT101"))).toEqual(
      expect.arrayContaining([["Final Exam", 40, 1], ["Midterm Exam", 20, 1], ["Research Paper", 20, 1], ["Presentation", 10, 1], ["Participation and discussion", 10, 1]]),
    );
    expect(latest("MATH201")?.status).toBe("historical");
  });
  it("keeps staff data to name, title, institutional e-mail and role — no phones or photos", () => {
    const text = JSON.stringify(snap);
    expect(text).not.toMatch(/\b033[\s\d-]{5,}/);
    expect(text).not.toMatch(/\.(jpe?g|png)"/i);
    for (const c of snap.courses)
      for (const s of c.syllabi)
        for (const p of s.staff ?? []) {
          expect(Object.keys(p).sort()).toEqual(["email", "name", "role", "title"]);
          if (p.email) expect(p.email).toMatch(/^[\w.%+-]+@ius\.edu\.ba$/);
        }
  });
  it("has section timetables for MATH101 (lectures and tutorials)", () => {
    const s = latest("MATH101")!;
    expect(s.sections?.some((x) => x.kind === "lecture")).toBe(true);
    expect(s.sections?.some((x) => x.kind === "tutorial")).toBe(true);
    expect(s.staff?.find((p) => p.role === "lecturer")?.name).toBeTruthy();
  });
});

describe("parseIusSyllabus — sections and staff", () => {
  const html = readFileSync(path.join(import.meta.dirname, "__fixtures__", "ius-syllabus-sections.html"), "utf8");
  const p = parseIusSyllabus(html);
  it("reads lecture and tutorial sections with times and rooms", () => {
    expect(p.sections?.filter((s) => s.kind === "lecture").length).toBe(3);
    expect(p.sections?.find((s) => s.kind === "lecture" && s.section === "2")?.slots).toEqual([{ weekday: 1, start: "09:00", end: "11:50", venue: "B F2.16" }]);
    expect(p.sections?.some((s) => s.kind === "tutorial")).toBe(true);
  });
  it("reads staff without phone numbers", () => {
    expect(p.staff).toEqual([
      { name: "Ada Lovelace", role: "lecturer", title: "Full Professor Dr.", email: "alovelace@ius.edu.ba" },
      { name: "Alan Turing", role: "assistant", title: null, email: "aturing@ius.edu.ba" },
    ]);
    expect(JSON.stringify(p)).not.toContain("033");
  });
  it("reads office hours and the textbook", () => {
    expect(p.office_hours?.[0]).toEqual({ day: "Monday", time: "12:00–14:00", office: "A F1.32" });
    expect(p.textbooks?.[0]).toMatch(/^University Calculus/);
  });
});
