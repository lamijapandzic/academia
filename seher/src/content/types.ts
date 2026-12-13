export type Lang = "bs" | "tr";
export type L10n = Record<Lang, string>;

/** How strong the evidence is — shown to the user next to every item. */
export type EvidenceType = "quran" | "sahih" | "hasan" | "disputed" | "scholarly" | "local";

export type VerificationStatus = "draft" | "awaiting_verification" | "verified" | "published" | "archived";

export interface Evidence {
  type: EvidenceType;
  /** Precise citation, e.g. "Buhari, 1901; Muslim, 760" or "El-Kadr, 97:1–5". */
  ref: string;
  /** A SUMMARY of the evidence, never presented as a direct quotation. */
  summary: L10n;
}

export interface Verification {
  status: VerificationStatus;
  reviewer: string | null;
  verifiedAt: string | null;
}

export interface Dua {
  id: string;
  arabic: string;
  transliteration: string;
  meaning: L10n;
  ref: string;
  evidence: EvidenceType;
  verification: Verification;
}
