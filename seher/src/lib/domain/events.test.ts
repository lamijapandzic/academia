import { describe, expect, it } from "vitest";
import { EVENT_CONTENT } from "@/content/events";
import { EVENTS, isMonThu, isWhiteDay, occurrencesForHijriYear, upcomingOccurrences, VERIFIED_DATES } from "./events";
import { toHijri } from "./hijri";
import { addDays, weekdayOf } from "./time";

describe("calendar events", () => {
  const y1448 = occurrencesForHijriYear(1448, "BA");
  const find = (id: string) => y1448.find((o) => o.eventId === id)!;

  it("anchor to the correct hijri dates", () => {
    expect(toHijri(find("ramadan-start").start)).toMatchObject({ month: 9, day: 1 });
    expect(toHijri(find("arafah").start)).toMatchObject({ month: 12, day: 9 });
    expect(toHijri(find("eid-al-adha").start)).toMatchObject({ month: 12, day: 10 });
    expect(toHijri(find("ashura").start)).toMatchObject({ month: 1, day: 10 });
  });

  it("start night events on the evening before the hijri day", () => {
    const qadr = find("laylat-al-qadr");
    expect(qadr.night).toBe(true);
    expect(toHijri(addDays(qadr.start, 1))).toMatchObject({ month: 9, day: 27 });
    const miraj = find("miraj");
    expect(toHijri(addDays(miraj.start, 1))).toMatchObject({ month: 7, day: 27 });
  });

  it("put Raghaib on the Thursday evening before the first Friday of Rajab", () => {
    for (const y of [1446, 1447, 1448, 1449]) {
      const r = occurrencesForHijriYear(y, "TR").find((o) => o.eventId === "raghaib")!;
      expect(weekdayOf(r.start)).toBe(4);
      const friday = addDays(r.start, 1);
      expect(toHijri(friday).month).toBe(7);
      expect(toHijri(friday).day).toBeLessThanOrEqual(7);
    }
  });

  it("mark every date as an estimate while no verified override exists", () => {
    expect(VERIFIED_DATES).toHaveLength(0);
    expect(y1448.every((o) => o.status === "estimated")).toBe(true);
  });

  it("list upcoming events in date order from 13 Dec 2026", () => {
    const up = upcomingOccurrences("2026-12-13", "BA", 400);
    expect(up[0].eventId).toBe("miraj");
    expect(up[0].start).toBe("2027-01-04");
    for (let i = 1; i < up.length; i++) expect(up[i].start >= up[i - 1].start).toBe(true);
  });

  it("detect white days and Monday/Thursday", () => {
    expect(isMonThu("2026-12-14")).toBe(true); // Monday
    expect(isMonThu("2026-12-13")).toBe(false);
    const white = occurrencesForHijriYear(1448, "BA").filter((o) => o.eventId === "white-days");
    expect(white).toHaveLength(12);
    expect(white.every((o) => isWhiteDay(o.start) && isWhiteDay(o.end))).toBe(true);
  });

  it("have content with references for every event, pending verification", () => {
    for (const e of EVENTS) {
      const c = EVENT_CONTENT[e.id];
      expect(c.evidence.length).toBeGreaterThan(0);
      for (const ev of c.evidence) expect(ev.ref.trim()).not.toBe("");
      expect(c.verification.status).toBe("awaiting_verification");
      expect(c.verification.reviewer).toBeNull();
    }
  });
});
