import { describe, expect, it } from "vitest";
import { CORE_DUAS, DUA_CATEGORIES, DUA_CATEGORY_NAMES } from "./duas";
import { DUAS } from "./duas-all";
import { EVENT_CONTENT } from "./events";

describe("dua library", () => {
  it("has no empty category and names every category in both languages", () => {
    for (const c of DUA_CATEGORIES) {
      expect(DUAS.some((d) => d.categories.includes(c)), c).toBe(true);
      expect(DUA_CATEGORY_NAMES[c].bs && DUA_CATEGORY_NAMES[c].tr, c).toBeTruthy();
    }
  });

  it("only uses sound evidence for Sunnah duas and keeps everything pending review", () => {
    for (const d of DUAS) {
      if (d.kind === "sunnah") expect(["sahih", "hasan"], d.id).toContain(d.evidence);
      else expect(d.evidence, d.id).toBe("quran");
      expect(d.verification.status, d.id).toBe("awaiting_verification");
      expect(d.transliteration.bs && d.transliteration.tr && d.meaning.bs && d.meaning.tr, d.id).toBeTruthy();
    }
  });

  it("keeps calendar duas in the core set the calendar loads", () => {
    for (const e of Object.values(EVENT_CONTENT)) for (const id of e.duas) expect(CORE_DUAS.some((d) => d.id === id), id).toBe(true);
  });
});
