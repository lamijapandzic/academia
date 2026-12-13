"use client";

import { Check, Copy, Repeat } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { DuaEntry } from "@/content/duas";
import { useReview } from "@/lib/content-status";
import { useT } from "@/lib/prefs";
import { EvidenceBadge, StatusBadge } from "./evidence";
import { Badge, Card, cx } from "./ui";

export function DuaCard({ dua, className }: { dua: DuaEntry; className?: string }) {
  const { t, lang } = useT();
  const review = useReview();
  const [copied, setCopied] = useState(false);

  async function copy() {
    const text = `${dua.arabic}\n\n${dua.transliteration[lang]}\n\n${dua.meaning[lang]}\n(${dua.ref})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable (insecure context); button stays as is */
    }
  }

  return (
    <Card as="article" className={cx("scroll-mt-24 p-5", className)}>
      <div id={dua.id} className="sr-only" />
      <p className="arabic text-[24px] leading-[2.1] text-ink" lang="ar">
        {dua.arabic}
      </p>
      <p className="mt-3 text-[13px] italic leading-relaxed text-muted">
        <span className="sr-only">{t("event.transliteration")}: </span>
        {dua.transliteration[lang]}
      </p>
      <p className="mt-3 text-[15px] leading-relaxed">
        <span className="sr-only">{t("event.meaning")}: </span>
        {dua.meaning[lang]}
      </p>
      {dua.context ? <p className="mt-2 text-[13px] leading-relaxed text-muted">{dua.context[lang]}</p> : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <EvidenceBadge type={dua.evidence} />
        <span className="text-[12px] text-muted">{dua.ref}</span>
        {dua.repeat ? <Badge tone="gold">{t("dua.repeat", { n: dua.repeat })}</Badge> : null}
        <StatusBadge status={review.status("dua", dua.id, dua)} />
      </div>
      <div className="mt-3 flex gap-1 border-t border-border pt-3">
        <button type="button" onClick={copy} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-ink hover:bg-surface-2">
          {copied ? <Check className="h-4 w-4 text-primary dark:text-gold-ink" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          {copied ? t("dua.copied") : t("dua.copy")}
        </button>
        <Link
          href={`/tasbih?dua=${dua.id}${dua.repeat ? `&target=${dua.repeat}` : ""}`}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium text-ink hover:bg-surface-2"
        >
          <Repeat className="h-4 w-4" aria-hidden />
          {t("dua.count")}
        </Link>
      </div>
    </Card>
  );
}
