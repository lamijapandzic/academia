import { readFileSync } from "node:fs";
import path from "node:path";
import katex from "katex";
import { describe, expect, it } from "vitest";
import { FORMULA_PACKS, formulasForCourse, packsForCourse } from "./formula-packs";

describe("formula packs", () => {
  it.each(FORMULA_PACKS.flatMap((p) => p.formulas.map((f) => [p.id, f.name, f.latex] as const)))("%s: %s is valid LaTeX", (_p, _n, latex) => {
    expect(() => katex.renderToString(latex, { throwOnError: true, strict: "ignore" })).not.toThrow();
  });

  it("matches the expected courses", () => {
    const ids = (t: string) => packsForCourse(t).map((p) => p.id);
    expect(ids("Calculus I")).toEqual(["calculus"]);
    expect(ids("Differential Equations")).toEqual(["differential-equations"]);
    expect(ids("Introduction to Probability and Statistics")).toEqual(["statistics"]);
    expect(ids("Electrical Circuits II")).toEqual(["circuits"]);
    expect(ids("Financial Accounting")).toEqual(["finance"]);
    expect(ids("Introduction to Microeconomics")).toEqual(["economics"]);
    expect(ids("Physics")).toEqual(["mechanics", "circuits"]);
    expect(ids("Introduction to Visual Communication Design")).toEqual([]);
    expect(ids("Constitutional Law I")).toEqual([]);
  });

  it("does not repeat a formula that two packs share", () => {
    const names = formulasForCourse("General Chemistry and Thermodynamics").map((f) => f.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("only maps current IUS courses to sensible packs (snapshot of matches)", () => {
    const catalog = JSON.parse(readFileSync(path.join(import.meta.dirname, "..", "..", "..", "public", "data", "ius", "catalog.json"), "utf8")) as { courses: { title: string }[] };
    const matched = catalog.courses.filter((c) => packsForCourse(c.title).length).length;
    expect(matched).toBeGreaterThan(40);
  });
});
