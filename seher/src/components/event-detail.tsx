"use client";

import { ArrowLeft, BellOff, BookOpen, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { DUAS, EVENT_CONTENT } from "@/content/events";
import type { EvidenceType } from "@/content/types";
import { upcomingOccurrences, type EventId } from "@/lib/domain/events";
import { useT } from "@/lib/prefs";
import { useDay } from "@/lib/use-day";
import { EventIcon, useOccurrenceLabels } from "./event-row";
import { GeoPattern } from "./pattern";
import { Badge, Card, SectionTitle, Skeleton } from "./ui";

const EVIDENCE_TONE: Record<EvidenceType, "primary" | "gold" | "neutral"> = {
  quran: "primary",
  sahih: "primary",
  hasan: "gold",
  disputed: "neutral",
  scholarly: "neutral",
  local: "neutral",
};

export function EventDetail({ id }: { id: EventId }) {
  const { t, lang } = useT();
  const day = useDay();
  const labels = useOccurrenceLabels();
  const c = EVENT_CONTENT[id];
  const today = day?.wall.date;
  const country = day?.city.country;
  const dates = useMemo(
    () => (today && country ? upcomingOccurrences(today, country, 800, { includeWhiteDays: true }).filter((o) => o.eventId === id).slice(0, 3) : []),
    [today, country, id],
  );

  if (!day) return <Skeleton className="mt-2 h-96 w-full rounded-[var(--radius-card)]" />;
  const next = dates[0];

  return (
    <article className="flex flex-col gap-5 animate-rise">
      <Link href="/calendar?view=upcoming" className="inline-flex min-h-10 w-fit items-center gap-1.5 rounded-full pr-3 text-[14px] text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {t("event.back")}
      </Link>

      <header className="relative overflow-hidden rounded-[var(--radius-card)] bg-hero p-6 text-hero-ink shadow-soft">
        <GeoPattern opacity={0.05} className="text-hero-ink" />
        <div className="relative">
          <EventIcon id={id} className="h-6 w-6 text-gold" />
          <h1 className="mt-3 font-display text-[30px] font-medium leading-tight">{c.name[lang]}</h1>
          <p className="mt-1 text-[15px] text-hero-muted">{c.short[lang]}</p>
          {next ? (
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="text-[15px] font-medium">{labels.date(next)}</span>
              <span className="text-[13px] text-hero-muted tabular">{labels.hijri(next)}</span>
              <Badge tone="hero">{t(`status.${next.status}`)}</Badge>
            </div>
          ) : null}
        </div>
      </header>

      <aside className="flex gap-3 rounded-2xl border border-border bg-surface-2 p-4">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold-ink" aria-hidden />
        <div>
          <p className="text-[14px] font-semibold">{t(`status.${c.verification.status}`)}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">{t("status.contentNote")}</p>
        </div>
      </aside>

      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-5">
          <section aria-labelledby="sig">
            <SectionTitle id="sig">{t("event.significance")}</SectionTitle>
            <Card className="p-5">
              <p className="text-[16px] leading-relaxed">{c.about[lang]}</p>
            </Card>
          </section>

          <section aria-labelledby="evd">
            <SectionTitle id="evd">{t("event.evidence")}</SectionTitle>
            <Card className="divide-y divide-border">
              {c.evidence.map((e) => (
                <div key={e.ref} className="p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={EVIDENCE_TONE[e.type]}>{t(`evidence.${e.type}`)}</Badge>
                    <span className="text-[12px] text-muted">{e.ref}</span>
                  </div>
                  <p className="mt-2 text-[15px] leading-relaxed">{e.summary[lang]}</p>
                </div>
              ))}
            </Card>
          </section>

          {c.duas.length ? (
            <section aria-labelledby="duas">
              <SectionTitle id="duas">{t("event.duas")}</SectionTitle>
              {c.duas.map((d) => {
                const dua = DUAS[d];
                return (
                  <Card key={d} className="p-5">
                    <p className="arabic text-[24px] text-ink" lang="ar">{dua.arabic}</p>
                    <p className="mt-3 text-[13px] italic text-muted">
                      <span className="sr-only">{t("event.transliteration")}: </span>
                      {dua.transliteration}
                    </p>
                    <p className="mt-3 text-[15px] leading-relaxed">
                      <span className="sr-only">{t("event.meaning")}: </span>
                      {dua.meaning[lang]}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Badge tone={EVIDENCE_TONE[dua.evidence]}>{t(`evidence.${dua.evidence}`)}</Badge>
                      <span className="text-[12px] text-muted">{dua.ref}</span>
                      <Badge>{t(`status.${dua.verification.status}`)}</Badge>
                    </div>
                  </Card>
                );
              })}
            </section>
          ) : null}
        </div>

        <div className="flex flex-col gap-5">
          <section aria-labelledby="wor">
            <SectionTitle id="wor">{t("event.worship")}</SectionTitle>
            <Card className="p-5">
              <ul className="flex flex-col gap-3">
                {c.worship.map((w, i) => (
                  <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
                    <BookOpen className="mt-1 h-4 w-4 shrink-0 text-gold-ink" aria-hidden />
                    {w[lang]}
                  </li>
                ))}
              </ul>
            </Card>
          </section>

          {c.fasting ? (
            <section aria-labelledby="fas">
              <SectionTitle id="fas">{t("event.fasting")}</SectionTitle>
              <Card className="p-5">
                <p className="text-[15px] leading-relaxed">{c.fasting[lang]}</p>
              </Card>
            </section>
          ) : null}

          <section aria-labelledby="dts">
            <SectionTitle id="dts">{t("event.nextDates")}</SectionTitle>
            <Card className="divide-y divide-border">
              {dates.map((o) => (
                <div key={`${o.hijriYear}-${o.start}`} className="flex items-center justify-between gap-3 p-4">
                  <div>
                    <p className="text-[14px] font-medium">{labels.date(o)}</p>
                    <p className="text-[12px] text-gold-ink tabular">{labels.hijri(o)}</p>
                  </div>
                  <Badge>{t(`status.${o.status}`)}</Badge>
                </div>
              ))}
            </Card>
          </section>

          <section aria-labelledby="rem">
            <SectionTitle id="rem">{t("event.reminders")}</SectionTitle>
            <Card className="flex gap-3 p-5">
              <BellOff className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
              <p className="text-[14px] leading-relaxed text-muted">{t("event.remindersUnavailable")}</p>
            </Card>
          </section>
        </div>
      </div>
    </article>
  );
}
