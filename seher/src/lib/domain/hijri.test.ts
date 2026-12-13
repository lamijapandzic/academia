import { describe, expect, it } from "vitest";
import { fromHijri, hijriMonthLength, toHijri } from "./hijri";

describe("hijri (Umm al-Qura estimate)", () => {
  it("converts known dates", () => {
    // 1 Ramadan 1445 = 11 March 2024 (Umm al-Qura)
    expect(toHijri("2024-03-11")).toEqual({ year: 1445, month: 9, day: 1 });
    // 10 Dhu al-Hijjah 1445 = 16 June 2024
    expect(toHijri("2024-06-16")).toEqual({ year: 1445, month: 12, day: 10 });
  });

  it("round-trips every day across several years", () => {
    let date = "2024-01-01";
    for (let i = 0; i < 365 * 4; i++) {
      expect(fromHijri(toHijri(date))).toBe(date);
      const d = new Date(`${date}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 1);
      date = d.toISOString().slice(0, 10);
    }
  });

  it("has 29- or 30-day months", () => {
    for (let m = 1; m <= 12; m++) expect([29, 30]).toContain(hijriMonthLength(1448, m));
  });

  it("rejects a day 30 that does not exist", () => {
    const short = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].find((m) => hijriMonthLength(1448, m) === 29)!;
    expect(() => fromHijri({ year: 1448, month: short, day: 30 })).toThrow(RangeError);
  });
});
