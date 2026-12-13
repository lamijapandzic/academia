import { describe, expect, it } from "vitest";
import { emptyDay, fastsBetween, prayerStreak, qadaRemaining, sanitizeTracker, setDay, summary, type DayLog, type TrackerData } from "./tracker";

const full = (): DayLog => ({ ...emptyDay(), prayers: { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true } });

function data(days: Record<string, DayLog>, qadaOwed = 0): TrackerData {
  return { version: 1, days, qadaOwed };
}

describe("tracker", () => {
  it("counts a streak through today, or through yesterday while today is incomplete", () => {
    const d = data({ "2026-12-10": full(), "2026-12-11": full(), "2026-12-12": full() });
    expect(prayerStreak(d, "2026-12-13")).toBe(3);
    expect(prayerStreak(setDay(d, "2026-12-13", full()), "2026-12-13")).toBe(4);
    expect(prayerStreak(setDay(d, "2026-12-11", emptyDay()), "2026-12-13")).toBe(1);
    expect(prayerStreak(data({}), "2026-12-13")).toBe(0);
  });

  it("summarises the last seven days", () => {
    const d = data({
      "2026-12-13": { ...full(), quranPages: 4, fast: "voluntary" },
      "2026-12-07": { ...emptyDay(), prayers: { ...emptyDay().prayers, fajr: true } },
      "2026-12-06": full(), // outside the window
    });
    expect(summary(d, "2026-12-13")).toEqual({ prayers: 6, prayersPossible: 35, fasts: 1, quranPages: 4 });
  });

  it("tracks make-up fasts and Ramadan fasts", () => {
    const d = data({ "2027-03-01": { ...emptyDay(), fast: "qada" }, "2027-03-02": { ...emptyDay(), fast: "qada" }, "2027-02-10": { ...emptyDay(), fast: "ramadan" } }, 5);
    expect(qadaRemaining(d)).toBe(3);
    expect(qadaRemaining({ ...d, qadaOwed: 1 })).toBe(0);
    expect(fastsBetween(d, "2027-02-08", "2027-03-09", "ramadan")).toBe(1);
  });

  it("drops empty days and rejects malformed input", () => {
    expect(setDay(data({ "2026-12-13": full() }), "2026-12-13", emptyDay()).days).toEqual({});
    const s = sanitizeTracker({ days: { "2026-12-13": { prayers: { fajr: true, isha: "yes" }, fast: "maybe", quranPages: 9999 }, nope: full(), "2026-12-14": {} }, qadaOwed: -3 });
    expect(s.days).toEqual({ "2026-12-13": { prayers: { fajr: true, dhuhr: false, asr: false, maghrib: false, isha: false }, fast: "none", quranPages: 604 } });
    expect(s.qadaOwed).toBe(0);
    expect(sanitizeTracker("garbage")).toEqual({ version: 1, days: {}, qadaOwed: 0 });
  });
});
