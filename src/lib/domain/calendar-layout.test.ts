import { describe, expect, it } from "vitest";
import { layoutDay, snapMinutes } from "./calendar-layout";
import type { CalendarItem } from "./calendar";

const item = (key: string, start: number | null, end: number | null, all_day = false): CalendarItem => ({
  key, source: "event", source_id: key, title: key, kind: "personal", course_id: null, date: "2026-11-30", end_date: "2026-11-30",
  start_minutes: start, end_minutes: end, all_day, location: null, editable: true, recurring: false, cancelled: false, done: false,
});

describe("layoutDay", () => {
  it("gives non-overlapping items the full width", () => {
    const r = layoutDay([item("a", 540, 600), item("b", 600, 660)]);
    expect(r.map((p) => [p.item.key, p.lane, p.lanes])).toEqual([["a", 0, 1], ["b", 0, 1]]);
  });

  it("splits overlapping items into lanes and reuses freed lanes", () => {
    const r = layoutDay([item("a", 540, 660), item("b", 570, 600), item("c", 600, 630), item("d", 700, 760)]);
    const m = Object.fromEntries(r.map((p) => [p.item.key, [p.lane, p.lanes]]));
    expect(m).toEqual({ a: [0, 2], b: [1, 2], c: [1, 2], d: [0, 1] });
  });

  it("ignores all-day items and enforces a minimum height", () => {
    const r = layoutDay([item("x", null, null, true), item("deadline", 1439, 1439)]);
    expect(r).toHaveLength(1);
    expect(r[0]!.end - r[0]!.start).toBe(20);
  });

  it("snaps to a grid", () => {
    expect(snapMinutes(547)).toBe(540);
    expect(snapMinutes(553)).toBe(555);
    expect(snapMinutes(-30)).toBe(0);
    expect(snapMinutes(1439)).toBe(1425);
  });
});
