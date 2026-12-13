import { describe, expect, it } from "vitest";
import { formatGregorian, formatTimestamp } from "./format";

describe("format", () => {
  it("writes Gregorian dates in Bosnian and Turkish", () => {
    expect(formatGregorian("bs", "2026-12-13")).toBe("13. decembar 2026.");
    expect(formatGregorian("tr", "2026-12-13")).toBe("13 Aralık 2026");
  });

  it("writes timestamps in local time with our own month names", () => {
    // Local time depends on the machine; compare against the same instant built locally.
    const d = new Date(2026, 11, 13, 9, 5, 7);
    expect(formatTimestamp("bs", d.toISOString())).toBe("13. decembar 2026. 09:05");
    expect(formatTimestamp("tr", d.toISOString(), { seconds: true })).toBe("13 Aralık 2026 09:05:07");
  });
});
