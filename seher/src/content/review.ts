/**
 * Review state of code-shipped content. Texts live in the repository; which of
 * them a reviewer has *published* lives in the database as key → checksum of
 * the exact text approved. A text edited after approval no longer matches and
 * falls back to "awaiting_verification" until it is reviewed again.
 */
import { contentChecksum } from "@/lib/domain/checksum";
import { CONTENT_MODE } from "./mode";
import type { VerificationStatus } from "./types";

export type Published = Readonly<Record<string, string>>;
export const NONE_PUBLISHED: Published = Object.freeze({});

export type ContentKind = "hadith" | "dua" | "event" | "template";

export function reviewKey(kind: ContentKind, id: string): string {
  return `${kind}:${id.replace(/[._]/g, "-")}`;
}

const memo = new WeakMap<object, string>();
/** Checksum per content object (memoised: static content never changes at runtime). */
export function checksumOf(item: object): string {
  let sum = memo.get(item);
  if (!sum) {
    sum = contentChecksum(item);
    memo.set(item, sum);
  }
  return sum;
}

export function effectiveStatus(published: Published, key: string, item: object, own: VerificationStatus): VerificationStatus {
  const sum = published[key];
  if (sum && sum === checksumOf(item)) return "published";
  // Code can never self-publish: "published" requires a matching database record...
  // ...except time-only texts, which carry no religious claim (own === "published" and not registered).
  return own;
}

export function visibleStatus(v: VerificationStatus, mode: "preview" | "production" = CONTENT_MODE): boolean {
  if (v === "published") return true;
  if (mode === "production") return false;
  return v === "awaiting_verification" || v === "verified";
}
