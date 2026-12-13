import { describe, expect, it } from "vitest";
import { addDays, diffDays, wallClock, zonedInstant, zoneOffsetMinutes } from "./time";

describe("wall clock", () => {
  it("uses the city zone, not the host zone", () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Sarajevo (CET, +1) and Istanbul (+3)
    const at = new Date("2026-12-31T23:30:00Z");
    expect(wallClock(at, "Europe/Sarajevo").date).toBe("2027-01-01");
    expect(wallClock(at, "Europe/Istanbul").minutes).toBe(2 * 60 + 30);
  });

  it("knows Sarajevo observes DST and Istanbul does not", () => {
    expect(zoneOffsetMinutes(new Date("2026-01-15T12:00:00Z"), "Europe/Sarajevo")).toBe(60);
    expect(zoneOffsetMinutes(new Date("2026-07-15T12:00:00Z"), "Europe/Sarajevo")).toBe(120);
    expect(zoneOffsetMinutes(new Date("2026-01-15T12:00:00Z"), "Europe/Istanbul")).toBe(180);
    expect(zoneOffsetMinutes(new Date("2026-07-15T12:00:00Z"), "Europe/Istanbul")).toBe(180);
  });

  it("maps wall times to instants across the spring-forward day", () => {
    // 29 March 2026: clocks go 02:00 → 03:00 in Sarajevo
    expect(zonedInstant("2026-03-29", 60, "Europe/Sarajevo").toISOString()).toBe("2026-03-29T00:00:00.000Z");
    expect(zonedInstant("2026-03-29", 4 * 60, "Europe/Sarajevo").toISOString()).toBe("2026-03-29T02:00:00.000Z");
    // autumn: 25 Oct 2026, 12:00 local is CET (+1)
    expect(zonedInstant("2026-10-25", 12 * 60, "Europe/Sarajevo").toISOString()).toBe("2026-10-25T11:00:00.000Z");
  });

  it("does date arithmetic on ISO strings", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(diffDays("2026-12-13", "2027-01-05")).toBe(23);
  });
});
