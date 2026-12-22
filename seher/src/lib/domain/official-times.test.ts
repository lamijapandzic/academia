import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CITIES, cityById } from "./cities";
import { officialMinutes, parseDiyanetPage, parseHHMM, parseVaktijaYear, pruneDays, toPrayerMinutes, type OfficialTimes } from "./official-times";
import { prayerDay } from "./prayer";

const fixture = (name: string) => readFileSync(path.join(import.meta.dirname, "../../../test/fixtures", name), "utf8");

describe("parseHHMM / toPrayerMinutes", () => {
  it("parses published times", () => {
    expect(parseHHMM("5:33")).toBe(333);
    expect(parseHHMM("13:07")).toBe(787);
    expect(parseHHMM("24:00")).toBeNull();
    expect(parseHHMM("7.15")).toBeNull();
  });
  it("rejects out-of-order or incomplete days", () => {
    expect(toPrayerMinutes(["5:33", "7:12", "11:46", "13:55", "16:18", "17:45"])?.dhuhr).toBe(11 * 60 + 46);
    expect(toPrayerMinutes(["5:33", "7:12", "11:46", "13:55", "17:45", "16:18"])).toBeNull();
    expect(toPrayerMinutes(["5:33", "7:12"])).toBeNull();
  });
});

describe("vaktija.ba (IZ BiH) yearly table", () => {
  const { locationId, days } = parseVaktijaYear(JSON.parse(fixture("vaktija-ba-77-2026.json")));

  it("reads every day of the year as published", () => {
    expect(locationId).toBe(77);
    expect(Object.keys(days)).toHaveLength(365);
    // Values checked against api.vaktija.ba/vaktija/v1/77 on 22 Dec 2026.
    expect(days["2026-12-22"]).toEqual(["05:33", "07:12", "11:46", "13:55", "16:18", "17:45"]);
  });

  it("already contains the clock changes (no shifting on our side)", () => {
    // Summer time began on Sunday 29 March 2026 and ended on Sunday 25 October 2026.
    expect(parseHHMM(days["2026-03-29"][2])! - parseHHMM(days["2026-03-28"][2])!).toBe(59);
    expect(parseHHMM(days["2026-10-25"][2])! - parseHHMM(days["2026-10-24"][2])!).toBe(-61);
  });

  it("rejects an unexpected response", () => {
    expect(() => parseVaktijaYear({ id: 77, lokacija: "Sarajevo", vakat: [] })).toThrow();
  });
});

describe("Diyanet district page", () => {
  const days = parseDiyanetPage(fixture("diyanet-9541.html"));

  it("reads the weekly, monthly and yearly tables", () => {
    // Values as shown on namazvakitleri.diyanet.gov.tr for İstanbul on 22 Dec 2026.
    expect(days["2026-12-22"]).toEqual(["06:47", "08:19", "13:07", "15:26", "17:46", "19:13"]);
    expect(days["2027-01-21"]).toEqual(["06:48", "08:17", "13:20", "15:50", "18:13", "19:37"]);
    expect(days["2027-12-31"]).toEqual(["06:50", "08:22", "13:12", "15:31", "17:52", "19:18"]);
    expect(Object.keys(days).filter((d) => d.startsWith("2027-"))).toHaveLength(365);
  });

  it("decodes Turkish month names written as HTML entities", () => {
    expect(days["2027-09-15"]).toHaveLength(6); // "Eyl&#252;l"
    expect(days["2027-02-10"]).toHaveLength(6); // "Şubat"
  });

  it("fails loudly when the page layout changes", () => {
    expect(() => parseDiyanetPage("<html><body>Bakım çalışması</body></html>")).toThrow();
  });
});

describe("prayerDay with an official table", () => {
  const sarajevo = cityById("sarajevo")!;
  const official: OfficialTimes = {
    provider: "vaktija.ba",
    locationId: 77,
    fetchedAt: "2026-12-22T20:00:00Z",
    days: parseVaktijaYear(JSON.parse(fixture("vaktija-ba-77-2026.json"))).days,
  };

  it("uses the official times and says so", () => {
    const d = prayerDay(sarajevo, "2026-12-22", official);
    expect(d.source).toBe("official-izbih");
    expect(d.times.dhuhr).toBe(11 * 60 + 46);
    expect(d.times.fajr).toBe(5 * 60 + 33);
  });

  it("falls back to the labelled estimate for dates the table does not cover", () => {
    expect(prayerDay(sarajevo, "2028-06-01", official).source).toBe("calculated");
  });

  it("never applies one city's table to another city", () => {
    expect(prayerDay(cityById("tuzla")!, "2026-12-22", official).source).toBe("calculated");
  });

  it("officialMinutes and pruneDays", () => {
    expect(officialMinutes(null, "2026-12-22")).toBeNull();
    expect(Object.keys(pruneDays(official.days, "2026-12-20"))).toHaveLength(12);
  });
});

describe("city mapping", () => {
  it("gives every city an official source matching its country", () => {
    for (const c of CITIES) expect(c.official.provider).toBe(c.country === "BA" ? "vaktija.ba" : "diyanet");
    const ids = CITIES.map((c) => `${c.official.provider}:${c.official.id}`);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
