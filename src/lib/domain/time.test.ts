import { describe, expect, it } from "vitest";
import { addDays, daysBetween, formatDuration, isoWeekday, minutesToTime, timeToMinutes, wallClock } from "./time";

describe("date arithmetic", () => {
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29"); // leap year
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("is unaffected by daylight-saving transitions", () => {
    // Europe switches clocks on 2026-03-29 and 2026-10-25.
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
  });

  it("computes ISO weekdays", () => {
    expect(isoWeekday("2026-11-30")).toBe(1); // Monday
    expect(isoWeekday("2026-11-29")).toBe(7); // Sunday
  });

  it("converts between times and minutes", () => {
    expect(timeToMinutes("09:30")).toBe(570);
    expect(minutesToTime(570)).toBe("09:30");
    expect(minutesToTime(0)).toBe("00:00");
  });
});

describe("wallClock", () => {
  const instant = new Date("2026-11-28T23:30:00Z");

  it("reads the wall clock in the requested time zone", () => {
    expect(wallClock(instant, "UTC")).toEqual({ date: "2026-11-28", minutes: 23 * 60 + 30, weekday: 6 });
    // Sarajevo is UTC+1 in winter, so it is already Sunday there.
    expect(wallClock(instant, "Europe/Sarajevo")).toEqual({ date: "2026-11-29", minutes: 30, weekday: 7 });
    expect(wallClock(instant, "America/New_York").date).toBe("2026-11-28");
  });

  it("falls back to UTC for an invalid zone", () => {
    expect(wallClock(instant, "Not/AZone").date).toBe("2026-11-28");
  });
});

describe("formatDuration", () => {
  it.each([
    [0, "0m"],
    [45, "45m"],
    [60, "1h"],
    [95, "1h 35m"],
    [1440, "1d"],
    [1440 + 180, "1d 3h"],
    [-5, "0m"],
  ])("%i minutes → %s", (m, expected) => {
    expect(formatDuration(m)).toBe(expected);
  });
});
