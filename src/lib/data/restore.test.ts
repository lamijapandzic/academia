import { describe, expect, it } from "vitest";
import { RELATIONS } from "./relations";
import { NOT_RESTORED, asSnapshot, orderWithinTable, remapRow, restoreOrder, selfReferences, summarise } from "./restore";

const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
const c = "33333333-3333-4333-8333-333333333333";

describe("restore", () => {
  it("orders tables parents-first and skips non-restorable ones", () => {
    const order = restoreOrder();
    for (const r of RELATIONS) {
      if (!order.includes(r.child as never) || !order.includes(r.parent as never) || r.child === r.parent) continue;
      expect(order.indexOf(r.parent as never), `${r.parent} before ${r.child}`).toBeLessThan(order.indexOf(r.child as never));
    }
    for (const n of NOT_RESTORED) expect(order).not.toContain(n);
  });

  it("remaps ids, clears references to skipped records and drops system columns", () => {
    const ids = new Map([[a, c]]);
    expect(remapRow({ id: a, user_id: b, created_at: "x", course_id: a, document_id: b, tags: ["x"], pinned: [a, b], university_id: "ius" }, ids)).toEqual({
      course_id: c,
      document_id: null,
      tags: ["x"],
      pinned: [c],
      university_id: "ius",
    });
    expect(remapRow({ replaces_assessment_id: a }, ids, ["replaces_assessment_id"])).toEqual({ replaces_assessment_id: null });
  });

  it("puts self-referenced rows first", () => {
    expect(selfReferences("assessments")).toEqual(["replaces_assessment_id"]);
    const rows = [
      { id: a, replaces_assessment_id: b },
      { id: b, replaces_assessment_id: null },
    ];
    expect(orderWithinTable(rows, ["replaces_assessment_id"]).map((r) => r.id)).toEqual([b, a]);
  });

  it("validates and summarises an export", () => {
    expect(() => asSnapshot({ hello: 1 })).toThrow(/Academia export/);
    const s = asSnapshot({ version: 1, exported_at: "", profile: null, preferences: null, academic_years: [], semesters: [{ id: a }], courses: [{ id: b }], instructors: [], course_schedules: [], tasks: [{ id: c }], documents: [{ id: c }] });
    expect(summarise(s)).toEqual({ counts: { semesters: 1, courses: 1, tasks: 1 }, total: 3, skipped: ["documents"] });
  });
});
