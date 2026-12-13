import { describe, expect, it } from "vitest";
import { cityById, nearestCity } from "./cities";
import { currentPrayer, nextPrayer, prayerDay } from "./prayer";
import { PRAYER_KEYS } from "./prayer-calc";
import { addDays } from "./time";

const sarajevo = cityById("sarajevo")!;
const istanbul = cityById("istanbul")!;

describe("calculated prayer times", () => {
  it("are in order and finite for every day of a year in every city", () => {
    for (const id of ["sarajevo", "bihac", "trebinje", "istanbul", "van", "antalya"]) {
      const city = cityById(id)!;
      let date = "2026-01-01";
      for (let i = 0; i < 365; i++) {
        const t = prayerDay(city, date).times;
        const vals = PRAYER_KEYS.map((k) => t[k]);
        vals.forEach((v) => expect(v).not.toBeNull());
        for (let j = 1; j < vals.length; j++) expect(vals[j]!).toBeGreaterThan(vals[j - 1]!);
        date = addDays(date, 1);
      }
    }
  });

  it("place dhuhr near local solar noon (sanity vs. equation of time)", () => {
    // Sarajevo, 3 Nov (EoT ≈ +16.4 min): solar noon ≈ 12:00 + (15 − 18.41)·4 min − 16.4 ≈ 11:30 CET
    const d = prayerDay(sarajevo, "2026-11-03").times.dhuhr!;
    expect(Math.abs(d - (11 * 60 + 30))).toBeLessThanOrEqual(2);
  });

  it("shift by one hour across the DST change in Sarajevo but not in Istanbul", () => {
    const before = prayerDay(sarajevo, "2026-03-28").times.dhuhr!;
    const after = prayerDay(sarajevo, "2026-03-29").times.dhuhr!;
    expect(after - before).toBeGreaterThanOrEqual(59);
    expect(after - before).toBeLessThanOrEqual(60);
    const ib = prayerDay(istanbul, "2026-03-28").times.dhuhr!;
    const ia = prayerDay(istanbul, "2026-03-29").times.dhuhr!;
    expect(Math.abs(ia - ib)).toBeLessThanOrEqual(1);
  });

  it("label themselves as calculated, never official", () => {
    expect(prayerDay(sarajevo, "2026-12-13").source).toBe("calculated");
  });

  it("finds the next and current prayer, rolling over to tomorrow's fajr", () => {
    const today = prayerDay(sarajevo, "2026-12-13");
    const tomorrow = prayerDay(sarajevo, "2026-12-14");
    const late = new Date("2026-12-13T22:30:00Z"); // 23:30 local
    expect(nextPrayer(sarajevo, today, tomorrow, late)).toMatchObject({ key: "fajr", tomorrow: true });
    expect(currentPrayer(sarajevo, today, late)).toBe("isha");
    const early = new Date("2026-12-13T02:00:00Z"); // 03:00 local, before fajr
    expect(currentPrayer(sarajevo, today, early)).toBeNull();
    expect(nextPrayer(sarajevo, today, tomorrow, early)?.key).toBe("fajr");
    const morning = new Date("2026-12-13T08:00:00Z"); // 09:00 local, after sunrise
    expect(currentPrayer(sarajevo, today, morning)).toBeNull();
    expect(nextPrayer(sarajevo, today, tomorrow, morning)?.key).toBe("dhuhr");
  });
});

describe("nearest city", () => {
  it("snaps to the closest supported city and refuses far positions", () => {
    expect(nearestCity(43.85, 18.39)?.id).toBe("sarajevo");
    expect(nearestCity(41.04, 29.0)?.id).toBe("istanbul");
    expect(nearestCity(48.2, 16.37)).toBeNull(); // Vienna
  });
});
