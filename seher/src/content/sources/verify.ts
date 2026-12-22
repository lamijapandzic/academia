/**
 * Mechanical check that every Arabic text in the app is a verbatim excerpt of
 * the source it cites. The original texts are vendored next to this file:
 *  - hadith-sources.json: hadith-api by fawazahmed0 (public domain): Buhari,
 *    Muslim, Tirmizi, Ebu Davud and Ibn Madže,
 *  - quran-sources.json: Tanzil Quran Text (Simple), tanzil.net.
 * Comparison ignores vowel marks and spelling variants of alif/hamza/ya/ta
 * marbuta and punctuation, so the check is about the words and their order,
 * not typography. It does not verify translations: those need a human.
 */
import hadithData from "./hadith-sources.json";
import quranData from "./quran-sources.json";

const COLLECTIONS: Record<string, string> = {
  Buhari: "bukhari",
  Muslim: "muslim",
  Tirmizi: "tirmidhi",
  "Ebu Davud": "abudawud",
  "Ibn Madže": "ibnmajah",
};

const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭ࣓-ࣿـ]/u;
const FOLD: Record<string, string> = {
  "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ة": "ه", "ؤ": "و", "ئ": "ي",
};

/** Letters only, without vowel marks, hamza or spelling variants. */
export function normalizeArabic(text: string): string {
  let out = "";
  for (const ch of text) {
    if (MARKS.test(ch)) continue;
    const c = FOLD[ch] ?? ch;
    if (c === "ء") continue;
    if (c >= "ء" && c <= "ي") out += c;
  }
  return out;
}

export type SourceRef =
  | { kind: "hadith"; collection: string; number: number; label: string }
  | { kind: "quran"; surah: number; from: number; to: number; label: string };

/** Parses "Buhari, 1; Muslim, 1907" or "El-Bekare, 2:201" into references. */
export function parseRefs(refs: string): SourceRef[] {
  return refs.split(";").map((raw) => {
    const label = raw.trim();
    const h = /^(Buhari|Muslim|Tirmizi|Ebu Davud|Ibn Madže), (\d+)$/.exec(label);
    if (h) return { kind: "hadith", collection: COLLECTIONS[h[1]], number: Number(h[2]), label };
    const q = /(\d+):(\d+)(?:[–-](\d+))?$/.exec(label);
    if (q) return { kind: "quran", surah: Number(q[1]), from: Number(q[2]), to: Number(q[3] ?? q[2]), label };
    throw new Error(`Unrecognised reference: ${label}`);
  });
}

const hadiths = hadithData.hadiths as Record<string, { n: number; text: string }[]>;
const verses = quranData.verses as Record<string, string>;

/** Original texts for a reference (several for Muslim, whose numbers group variants). */
export function sourceTexts(ref: SourceRef): string[] {
  if (ref.kind === "hadith") return (hadiths[`${ref.collection}:${ref.number}`] ?? []).map((x) => x.text);
  const parts: string[] = [];
  for (let a = ref.from; a <= ref.to; a++) {
    const v = verses[`${ref.surah}:${a}`];
    if (v === undefined) return [];
    parts.push(v);
  }
  return [parts.join(" ")];
}

/** True if `arabic` (segments split by "…") occurs, in order, in one of the texts. */
export function isVerbatimExcerpt(arabic: string, texts: string[]): boolean {
  const segments = arabic.split("…").map(normalizeArabic).filter(Boolean);
  if (segments.length === 0) return false;
  return texts.some((text) => {
    const src = normalizeArabic(text);
    let pos = 0;
    for (const seg of segments) {
      const k = src.indexOf(seg, pos);
      if (k < 0) return false;
      pos = k + seg.length;
    }
    return true;
  });
}

export const ALL_SOURCE_TEXTS: string[] = [...Object.values(hadiths).flat().map((x) => x.text), ...Object.values(verses)];
