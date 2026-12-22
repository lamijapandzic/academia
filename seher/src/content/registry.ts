/**
 * Everything a reviewer must approve before it can be published: the content
 * registry that the admin panel syncs into the database.
 */
import type { EvidenceType, VerificationStatus } from "./types";
import { DUAS } from "./duas-all";
import { ZIKR_AFTER_PRAYER } from "./zikr";
import { EVENT_CONTENT, MON_THU } from "./events";
import { HADITHS } from "./hadiths";
import { TEMPLATES } from "./notification-templates";
import { checksumOf, reviewKey, type ContentKind } from "./review";

export interface RegistryEntry {
  key: string;
  kind: ContentKind;
  /** Short label for reviewers. */
  title: string;
  checksum: string;
  arabic: string | null;
  transliteration: string | null;
  reference: string;
  grading: string | null;
  evidence: EvidenceType;
  bs: { body: string; explanation: string | null };
  tr: { body: string; explanation: string | null };
  /** The object whose checksum is approved, for the reviewer's full view. */
  content: object;
}

/** Template texts are checksummed without their (code-side) status. */
const templateBodies = new Map<string, object>();
export function templateContent(id: string): object {
  let c = templateBodies.get(id);
  if (!c) {
    const t = TEMPLATES[id];
    c = { bs: t.bs, tr: t.tr };
    templateBodies.set(id, c);
  }
  return c;
}

/** A short title for lists: cut at a word boundary, with an ellipsis. */
function clip(s: string, max = 90): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 40 ? cut.lastIndexOf(" ") : max).replace(/[,;:.\s]+$/, "")}…`;
}

export function registry(): RegistryEntry[] {
  const out: RegistryEntry[] = [];
  for (const h of HADITHS) {
    out.push({
      key: reviewKey("hadith", h.id), kind: "hadith", title: clip(h.text.bs), checksum: checksumOf(h),
      arabic: h.arabic, transliteration: null, reference: h.source, grading: h.grading, evidence: h.grading,
      bs: { body: h.text.bs, explanation: h.explanation.bs }, tr: { body: h.text.tr, explanation: h.explanation.tr }, content: h,
    });
  }
  for (const d of DUAS) {
    out.push({
      key: reviewKey("dua", d.id), kind: "dua", title: clip(d.meaning.bs), checksum: checksumOf(d),
      arabic: d.arabic, transliteration: d.transliteration.bs, reference: d.ref, grading: null, evidence: d.evidence,
      bs: { body: d.meaning.bs, explanation: d.context?.bs ?? null }, tr: { body: d.meaning.tr, explanation: d.context?.tr ?? null }, content: d,
    });
  }
  // Zikr steps are reviewed as duas, keyed "dua:zikr-<step>" (no new content kind).
  for (const z of ZIKR_AFTER_PRAYER) {
    out.push({
      key: reviewKey("dua", `zikr-${z.id}`), kind: "dua", title: `Zikr: ${clip(z.meaning.bs, 80)}`, checksum: checksumOf(z),
      arabic: z.arabic, transliteration: z.transliteration.bs, reference: z.ref, grading: null, evidence: z.evidence,
      bs: { body: z.meaning.bs, explanation: z.note?.bs ?? null }, tr: { body: z.meaning.tr, explanation: z.note?.tr ?? null }, content: z,
    });
  }
  for (const [id, e] of [...Object.entries(EVENT_CONTENT), ["mon-thu", MON_THU] as const]) {
    const about = "about" in e ? e.about : { bs: "", tr: "" };
    out.push({
      key: reviewKey("event", id), kind: "event", title: e.name.bs, checksum: checksumOf(e),
      arabic: null, transliteration: null, reference: e.evidence.map((x) => x.ref).join("; ") || "—", grading: null, evidence: e.evidence[0]?.type ?? "scholarly",
      bs: { body: about.bs, explanation: "short" in e ? (e.short as { bs: string }).bs : null }, tr: { body: about.tr, explanation: "short" in e ? (e.short as { tr: string }).tr : null }, content: e,
    });
  }
  for (const [id, t] of Object.entries(TEMPLATES)) {
    if (t.status === "published") continue; // time-only texts carry no religious claim
    const c = templateContent(id);
    out.push({
      key: reviewKey("template", id), kind: "template", title: id, checksum: checksumOf(c),
      arabic: null, transliteration: null, reference: "—", grading: null, evidence: "scholarly",
      bs: { body: `${t.bs.title} — ${t.bs.body}`, explanation: null }, tr: { body: `${t.tr.title} — ${t.tr.body}`, explanation: null }, content: c,
    });
  }
  return out;
}

export type { VerificationStatus };
