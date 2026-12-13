"use client";

import { ChevronDown, ScrollText } from "lucide-react";
import { useMemo } from "react";
import type { Hadith } from "@/content/hadiths";
import { useReview, useVisibleHadiths } from "@/lib/content-status";
import { itemForDate } from "@/lib/domain/daily";
import { addDays } from "@/lib/domain/time";
import { formatGregorian } from "@/lib/i18n/format";
import { useT } from "@/lib/prefs";
import { useDay } from "@/lib/use-day";
import { StatusBadge } from "./evidence";
import { Badge, Card, SectionTitle, Skeleton } from "./ui";


export function HadithBody({ hadith, large = false }: { hadith: Hadith; large?: boolean }) {
  const { t, lang } = useT();
  const review = useReview();
  return (
    <>
      <p className={large ? "arabic text-[24px] leading-[2.1]" : "arabic text-[20px] leading-[2]"} lang="ar">
        {hadith.arabic}
      </p>
      <blockquote className={large ? "mt-4 font-display text-[19px] leading-relaxed" : "mt-3 text-[15px] leading-relaxed"}>
        <span className="sr-only">{t("hadith.translation")}: </span>
        {lang === "tr" ? "“" : "„"}
        {hadith.text[lang]}
        {lang === "tr" ? "”" : "“"}
      </blockquote>
      <dl className="mt-4 grid gap-1 text-[13px] text-muted">
        <div className="flex gap-1.5">
          <dt>{t("hadith.narrator")}:</dt>
          <dd className="text-ink">{hadith.narrator[lang]}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt>{t("hadith.source")}:</dt>
          <dd className="text-ink">{hadith.source}</dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <Badge tone="primary">{t(`hadith.grade.${hadith.grading}`)}</Badge>
        {hadith.excerpt ? <Badge>{t("hadith.excerpt")}</Badge> : null}
        <StatusBadge status={review.status("hadith", hadith.id, hadith)} />
      </div>
    </>
  );
}

export function HadithView() {
  const { t, lang } = useT();
  const day = useDay();
  const pool = useVisibleHadiths();
  const date = day?.wall.date;
  const archive = useMemo(
    () => (date ? Array.from({ length: 14 }, (_, i) => addDays(date, -(i + 1))).map((d) => ({ date: d, hadith: itemForDate(d, pool) })) : []),
    [date, pool],
  );

  if (!day || !date) return <Skeleton className="mt-2 h-96 w-full rounded-[var(--radius-card)]" />;
  const today = itemForDate(date, pool);

  return (
    <div className="flex flex-col gap-6 animate-rise">
      <header className="pt-2">
        <h1 className="font-display text-[28px] font-medium leading-tight">{t("hadith.title")}</h1>
        <p className="mt-1 text-[14px] text-muted">{formatGregorian(lang, date, { weekday: true })}</p>
      </header>

      {!today ? (
        <Card className="flex gap-3 p-6">
          <ScrollText className="mt-0.5 h-5 w-5 shrink-0 text-gold-ink" aria-hidden />
          <p className="text-[15px] leading-relaxed text-muted">{t("hadith.empty")}</p>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <Card as="article" className="p-6">
            <HadithBody hadith={today} large />
            <div className="mt-5 border-t border-border pt-4">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{t("hadith.explanation")}</h2>
              <p className="mt-2 text-[15px] leading-relaxed">{today.explanation[lang]}</p>
            </div>
          </Card>

          <section aria-labelledby="h-arch">
            <SectionTitle id="h-arch">{t("hadith.archive")}</SectionTitle>
            <Card className="divide-y divide-border overflow-hidden">
              {archive.map(({ date: d, hadith }) =>
                hadith ? (
                  <details key={d} className="group">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0">
                        <span className="block text-[12px] text-muted">{formatGregorian(lang, d)}</span>
                        <span className="line-clamp-1 text-[14px]">{hadith.text[lang]}</span>
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                    </summary>
                    <div className="px-5 pb-5 pt-1">
                      <HadithBody hadith={hadith} />
                      <p className="mt-3 text-[14px] leading-relaxed text-muted">{hadith.explanation[lang]}</p>
                    </div>
                  </details>
                ) : null,
              )}
            </Card>
          </section>
        </div>
      )}
    </div>
  );
}
