import { describe, expect, it } from "vitest";
import type { VerifiedDate } from "./events";
import { toHijri } from "./hijri";
import { isRamadanDay, ramadanInfo, ramadanSpan } from "./ramadan";
import { addDays } from "./time";

describe("ramadan", () => {
  const span = ramadanSpan(1448, "BA");

  it("spans 29 or 30 days, ending the day before Eid al-Fitr", () => {
    expect([29, 30]).toContain(span.days);
    expect(toHijri(span.start)).toMatchObject({ month: 9, day: 1 });
    expect(toHijri(addDays(span.end, 1))).toMatchObject({ month: 10, day: 1 });
    expect(span.startStatus).toBe("estimated");
  });

  it("counts down before, numbers days during, flags the last ten", () => {
    const before = ramadanInfo(addDays(span.start, -10), "BA");
    expect(before).toMatchObject({ phase: "before", daysUntil: 10 });
    expect(ramadanInfo(span.start, "BA")).toMatchObject({ phase: "during", day: 1, lastTen: false });
    expect(ramadanInfo(span.end, "BA")).toMatchObject({ phase: "during", day: span.days, lastTen: true });
    const after = ramadanInfo(addDays(span.end, 1), "BA");
    expect(after.phase).toBe("before");
    expect(after.span.hijriYear).toBe(1449);
  });

  it("follows an officially announced start and Eid", () => {
    const start = addDays(span.start, 1);
    const eid = addDays(span.end, 2);
    const overrides: VerifiedDate[] = [
      { eventId: "ramadan-start", country: "BA", hijriYear: 1448, date: start, status: "confirmed", authorityRef: "IZ BiH", verifiedBy: "r", verifiedAt: "2027-02-01" },
      { eventId: "eid-al-fitr", country: "BA", hijriYear: 1448, date: eid, status: "announced", authorityRef: "IZ BiH", verifiedBy: "r", verifiedAt: "2027-03-01" },
    ];
    expect(isRamadanDay(span.start, "BA", overrides)).toBe(false);
    expect(isRamadanDay(start, "BA", overrides)).toBe(true);
    expect(isRamadanDay(addDays(eid, -1), "BA", overrides)).toBe(true);
    expect(isRamadanDay(eid, "BA", overrides)).toBe(false);
    expect(ramadanSpan(1448, "BA", overrides)).toMatchObject({ startStatus: "confirmed", endStatus: "announced" });
    // Other country unaffected
    expect(isRamadanDay(span.start, "TR", overrides)).toBe(isRamadanDay(span.start, "TR"));
  });
});
