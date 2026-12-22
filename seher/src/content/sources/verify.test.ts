import { describe, expect, it } from "vitest";
import { HADITHS } from "../hadiths";
import { DUAS } from "../duas-all";
import { DHIKR } from "../dhikr";
import { ALL_SOURCE_TEXTS, isVerbatimExcerpt, normalizeArabic, parseRefs, sourceTexts } from "./verify";

describe("normalizeArabic", () => {
  it("ignores vowel marks and spelling variants", () => {
    expect(normalizeArabic("الْأَعْمَالُ")).toBe(normalizeArabic("الأَعْمَالُ"));
    expect(normalizeArabic("لَا إِلَٰهَ")).toBe(normalizeArabic("لاَ إِلَهَ"));
    expect(normalizeArabic("السَّمَاءِ،")).toBe("السما");
  });
  it("keeps different words different", () => {
    expect(normalizeArabic("النُّشُورُ")).not.toBe(normalizeArabic("الْمَصِيرُ"));
  });
});

describe("isVerbatimExcerpt", () => {
  const src = ["قَالَ ‏\"‏ إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى ‏\"‏"];
  it("accepts an excerpt and ordered segments", () => {
    expect(isVerbatimExcerpt("إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ", src)).toBe(true);
    expect(isVerbatimExcerpt("إِنَّمَا الأَعْمَالُ … مَا نَوَى", src)).toBe(true);
  });
  it("rejects changed wording or order", () => {
    expect(isVerbatimExcerpt("إِنَّمَا الأَعْمَالُ بِالنِّيَّةِ", src)).toBe(false);
    expect(isVerbatimExcerpt("مَا نَوَى … إِنَّمَا الأَعْمَالُ", src)).toBe(false);
    expect(isVerbatimExcerpt("", src)).toBe(false);
  });
});

const items = [
  ...HADITHS.map((h) => ({ id: `hadith:${h.id}`, arabic: h.arabic, refs: h.source })),
  ...DUAS.map((d) => ({ id: `dua:${d.id}`, arabic: d.arabic, refs: d.ref })),
];

describe("Arabic texts match their cited sources", () => {
  it.each(items)("$id is a verbatim excerpt of its first reference", ({ arabic, refs }) => {
    const [primary] = parseRefs(refs);
    expect(sourceTexts(primary).length, `${primary.label} is not vendored`).toBeGreaterThan(0);
    expect(isVerbatimExcerpt(arabic, sourceTexts(primary)), primary.label).toBe(true);
  });

  it.each(items)("every reference of $id exists in the vendored sources", ({ refs }) => {
    for (const ref of parseRefs(refs)) expect(sourceTexts(ref).length, ref.label).toBeGreaterThan(0);
  });

  it("Qur'anic duas cite an ayah first", () => {
    for (const d of DUAS.filter((x) => x.kind === "quran")) expect(parseRefs(d.ref)[0].kind, d.id).toBe("quran");
  });

  it.each(DHIKR)("dhikr $id occurs verbatim in a vendored source", ({ arabic }) => {
    expect(isVerbatimExcerpt(arabic, ALL_SOURCE_TEXTS)).toBe(true);
  });
});
