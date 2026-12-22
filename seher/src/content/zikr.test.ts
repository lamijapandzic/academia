import { describe, expect, it } from "vitest";
import { ALL_SOURCE_TEXTS, isVerbatimExcerpt, parseRefs, sourceTexts } from "./sources/verify";
import { ZIKR_AFTER_PRAYER, zikrSteps } from "./zikr";

const quoted = ZIKR_AFTER_PRAYER.filter((s) => s.arabic !== null);
/** Qur'an and hadith citations of a step; the BiH practice note is not one. */
const citations = (ref: string) => parseRefs(ref.split(";").filter((r) => !r.trim().startsWith("Praksa u BiH")).join(";"));

describe("zikr after prayer", () => {
  it.each(quoted)("$id is a verbatim excerpt of its first reference", ({ arabic, ref }) => {
    const [primary] = parseRefs(ref);
    expect(sourceTexts(primary).length, `${primary.label} is not vendored`).toBeGreaterThan(0);
    expect(isVerbatimExcerpt(arabic!, sourceTexts(primary)), primary.label).toBe(true);
  });

  it("every cited Qur'an or hadith reference is vendored", () => {
    for (const s of ZIKR_AFTER_PRAYER) for (const r of citations(s.ref)) expect(sourceTexts(r).length, `${s.id}: ${r.label}`).toBeGreaterThan(0);
  });

  it("only labelled local customs come without a quoted text, and no local step quotes Arabic", () => {
    for (const s of ZIKR_AFTER_PRAYER) expect(s.arabic === null, s.id).toBe(s.evidence === "local");
  });

  it("the closing dua names its BiH source and cites its Qur'anic parts", () => {
    const dua = ZIKR_AFTER_PRAYER.find((s) => s.id === "closing-dua")!;
    expect(dua.ref.startsWith("Praksa u BiH")).toBe(true);
    expect(citations(dua.ref).map((r) => r.label)).toEqual(["El-Bekare, 2:201", "Ibrahim, 14:40–41", "Es-Saffat, 37:180–182"]);
  });

  it("the connecting phrases are labelled custom and never shown as Arabic", () => {
    for (const s of ZIKR_AFTER_PRAYER.filter((x) => x.lead)) expect(isVerbatimExcerpt(s.lead!.bs, ALL_SOURCE_TEXTS), s.id).toBe(false);
  });

  it("follows the 33 + 33 + 33 + 1 order of Muslim 597", () => {
    const ids = zikrSteps(false).map((s) => s.id);
    const i = ids.indexOf("subhanallah");
    expect(ids.slice(i, i + 4)).toEqual(["subhanallah", "alhamdulillah", "allahu-akbar", "tahlil"]);
    expect(zikrSteps(false).slice(i, i + 3).map((s) => s.count)).toEqual([33, 33, 33]);
  });

  it("keeps the optional suras out unless asked, and everything awaits review", () => {
    expect(zikrSteps(false).some((s) => s.optional)).toBe(false);
    expect(zikrSteps(true)).toHaveLength(ZIKR_AFTER_PRAYER.length);
    for (const s of ZIKR_AFTER_PRAYER) expect(s.verification.status).toBe("awaiting_verification");
    expect(new Set(ZIKR_AFTER_PRAYER.map((s) => s.id)).size).toBe(ZIKR_AFTER_PRAYER.length);
  });
});
