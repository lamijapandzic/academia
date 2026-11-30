import { describe, expect, it } from "vitest";
import { examPrepMinutes, freeIntervals, planStudy, type Demand } from "./planner";

const today = "2026-12-07"; // Monday
const demand = (over: Partial<Demand>): Demand => ({ key: "t1", title: "Problem set", kind: "task", course_id: "c1", task_id: "t1", assessment_id: null, deadline: "2026-12-09", deadlineMinutes: null, minutes: 100, priority: 1, ...over });
const base = { today, nowMinutes: 8 * 60, horizonDays: 14, settings: { day_start: "09:00", day_end: "13:00", max_daily_minutes: 120, block_minutes: 50, break_minutes: 10 } };

describe("free intervals", () => {
  it("removes busy time with buffers", () => {
    expect(freeIntervals(540, 780, [{ start: 600, end: 690 }])).toEqual([
      [540, 590],
      [700, 780],
    ]);
    expect(freeIntervals(540, 600, [{ start: 500, end: 700 }])).toEqual([]);
  });
});

describe("planner", () => {
  it("schedules blocks inside the window, outside classes, before the deadline", () => {
    const r = planStudy({ ...base, busy: [{ date: today, start: 9 * 60, end: 11 * 60 }], demands: [demand({})] });
    expect(r.unmet).toEqual([]);
    expect(r.sessions.reduce((s, x) => s + x.end - x.start, 0)).toBe(100);
    for (const x of r.sessions) {
      expect(x.date <= "2026-12-09").toBe(true);
      expect(x.start).toBeGreaterThanOrEqual(9 * 60);
      expect(x.end).toBeLessThanOrEqual(13 * 60);
      if (x.date === today) expect(x.start).toBeGreaterThanOrEqual(11 * 60 + 10);
    }
  });

  it("respects the daily maximum and rest days, spreading work over days", () => {
    const r = planStudy({ ...base, settings: { ...base.settings, rest_days: [2] }, busy: [], demands: [demand({ minutes: 300, deadline: "2026-12-10" })] });
    const perDay = new Map<string, number>();
    for (const x of r.sessions) perDay.set(x.date, (perDay.get(x.date) ?? 0) + x.end - x.start);
    expect([...perDay.values()].every((m) => m <= 120)).toBe(true);
    expect(perDay.has("2026-12-08")).toBe(false); // Tuesday is a rest day
    expect(r.sessions.filter((x) => x.date === today).length).toBeLessThanOrEqual(2);
  });

  it("finishes tasks before their due time on the due day", () => {
    const r = planStudy({ ...base, busy: [], demands: [demand({ deadline: today, deadlineMinutes: 10 * 60, minutes: 50 })] });
    expect(r.sessions).toEqual([expect.objectContaining({ date: today, start: 540, end: 590 })]);
  });

  it("puts earlier deadlines first and reports what doesn't fit", () => {
    const r = planStudy({
      ...base,
      horizonDays: 2,
      busy: [],
      demands: [demand({ key: "late", deadline: "2026-12-20", minutes: 600 }), demand({ key: "soon", deadline: today, minutes: 100 })],
    });
    expect(r.sessions[0]!.key).toBe("soon");
    expect(r.unmet.map((u) => u.demand.key)).toEqual(["late"]);
    expect(r.unmet[0]!.missingMinutes).toBeGreaterThan(0);
  });

  it("flags past deadlines and never schedules in the past", () => {
    const r = planStudy({ ...base, nowMinutes: 12 * 60 + 30, busy: [], demands: [demand({ deadline: "2026-12-01" }), demand({ key: "now", deadline: today, minutes: 50 })] });
    expect(r.unmet.find((u) => u.demand.deadline === "2026-12-01")?.reason).toMatch(/passed/);
    expect(r.sessions.filter((x) => x.date === today)).toEqual([]);
  });

  it("does not overlap its own blocks and leaves breaks", () => {
    const r = planStudy({ ...base, busy: [], demands: [demand({ key: "a", minutes: 50 }), demand({ key: "b", minutes: 50 })] });
    const day = r.sessions.filter((x) => x.date === today).sort((x, y) => x.start - y.start);
    for (let i = 1; i < day.length; i++) expect(day[i]!.start).toBeGreaterThanOrEqual(day[i - 1]!.end + 10);
  });

  it("is deterministic", () => {
    const args = { ...base, busy: [], demands: [demand({ minutes: 220, deadline: "2026-12-12" })] };
    expect(planStudy(args)).toEqual(planStudy(args));
  });

  it("scales exam prep by weight", () => {
    expect(examPrepMinutes(25, { exam_prep_hours: 6 })).toBe(360);
    expect(examPrepMinutes(50, { exam_prep_hours: 6 })).toBe(720);
    expect(examPrepMinutes(5, { exam_prep_hours: 6 })).toBe(180);
    expect(examPrepMinutes(null, {})).toBe(360);
  });
});
