import { describe, expect, it } from "vitest";
import { EVENT_CONTENT, MON_THU } from "@/content/events";
import { DUAS } from "@/content/duas-all";
import { HADITHS } from "@/content/hadiths";
import { GREGORIAN_MONTHS, HIJRI_MONTHS, MESSAGES, WEEKDAYS, WEEKDAYS_SHORT } from "./messages";
import { formatGregorian, formatHijri, translate } from "./format";

function vars(s: string) {
  return [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

describe("translations", () => {
  it("bs and tr have the same keys and the same placeholders", () => {
    const bsKeys = Object.keys(MESSAGES.bs).sort();
    expect(Object.keys(MESSAGES.tr).sort()).toEqual(bsKeys);
    for (const k of bsKeys) {
      const key = k as keyof typeof MESSAGES.bs;
      expect(vars(MESSAGES.tr[key]), k).toEqual(vars(MESSAGES.bs[key]));
      expect(MESSAGES.tr[key].trim(), k).not.toBe("");
    }
  });

  it("calendar name lists are complete", () => {
    for (const l of ["bs", "tr"] as const) {
      expect(GREGORIAN_MONTHS[l]).toHaveLength(12);
      expect(HIJRI_MONTHS[l]).toHaveLength(12);
      expect(WEEKDAYS[l]).toHaveLength(7);
      expect(WEEKDAYS_SHORT[l]).toHaveLength(7);
    }
  });

  it("religious content is present in both languages", () => {
    const texts = [
      ...Object.values(EVENT_CONTENT).flatMap((c) => [c.name, c.short, c.about, ...c.worship, ...(c.fasting ? [c.fasting] : []), ...c.evidence.map((e) => e.summary)]),
      ...DUAS.flatMap((d) => [d.meaning, ...(d.context ? [d.context] : [])]),
      ...HADITHS.flatMap((h) => [h.text, h.explanation, h.narrator]),
      MON_THU.name,
      MON_THU.about,
    ];
    for (const t of texts) {
      expect(t.bs.trim()).not.toBe("");
      expect(t.tr.trim()).not.toBe("");
      expect(t.bs).not.toBe(t.tr);
    }
  });

  it("formats dates naturally", () => {
    expect(formatGregorian("bs", "2026-12-13", { weekday: true })).toBe("Nedjelja, 13. decembar 2026.");
    expect(formatGregorian("tr", "2026-12-13", { weekday: true })).toBe("13 Aralık 2026 Pazar");
    expect(formatHijri("bs", { year: 1448, month: 7, day: 4 })).toBe("4. redžeb 1448.");
    expect(formatHijri("tr", { year: 1448, month: 7, day: 4 })).toBe("4 Recep 1448");
    expect(translate("tr", "prayer.until", { prayer: "Akşam" })).toBe("Akşam vaktine");
  });
});
