"use client";

import type { EvidenceType, VerificationStatus } from "@/content/types";
import { useT } from "@/lib/prefs";
import { Badge } from "./ui";

const TONE: Record<EvidenceType, "primary" | "gold" | "neutral"> = {
  quran: "primary",
  sahih: "primary",
  hasan: "gold",
  disputed: "neutral",
  scholarly: "neutral",
  local: "neutral",
};

export function EvidenceBadge({ type }: { type: EvidenceType }) {
  const { t } = useT();
  return <Badge tone={TONE[type]}>{t(`evidence.${type}`)}</Badge>;
}

export function StatusBadge({ status }: { status: VerificationStatus }) {
  const { t } = useT();
  return <Badge tone={status === "published" || status === "verified" ? "primary" : "neutral"}>{t(`status.${status}`)}</Badge>;
}
