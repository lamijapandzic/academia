"use client";

import { BadgeCheck, Bell, BookHeart, CalendarDays, ChevronRight, CircleDot, Clock, Info, MapPin, Moon, NotebookPen } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { itemForDate } from "@/lib/domain/daily";
import { upcomingOccurrences } from "@/lib/domain/events";
import { ramadanInfo } from "@/lib/domain/ramadan";
import { CORE_DUAS } from "@/content/duas";
import { useOverrides, useReview, useVisibleDuas, useVisibleHadiths } from "@/lib/content-status";
import { toHijri } from "@/lib/domain/hijri";
import { PRAYER_KEYS } from "@/lib/domain/prayer-calc";
import { formatMinutes, zonedInstant } from "@/lib/domain/time";
import { formatCountdown, formatGregorian, formatHijri } from "@/lib/i18n/format";
import { usePrefs, useT } from "@/lib/prefs";
import { useDay } from "@/lib/use-day";
import { EvidenceBadge, StatusBadge } from "./evidence";
import { EventRow } from "./event-row";
import { GeoPattern } from "./pattern";
import { Badge, Card, cx, SectionTitle, Skeleton } from "./ui";

export function HomeView() {
  const prefs = usePrefs();
  const { t, lang } = useT();
  const day = useDay();
  const overrides = useOverrides();
  const review = useReview();
  const hadithPool = useVisibleHadiths();
  const duaPool = useVisibleDuas(CORE_DUAS);
  const today = day?.wall.date;
  const country = day?.city.country;

  const upcoming = useMemo(
    () => (today && country ? upcomingOccurrences(today, country, 400, { overrides }).slice(0, 2) : []),
    [today, country, overrides],
  );

  if (!day || !prefs) return <HomeSkeleton />;
  const ramadan = ramadanInfo(day.wall.date, day.city.country, overrides);
  const hadith = itemForDate(day.wall.date, hadithPool);
  const dua = itemForDate(day.wall.date, duaPool);

  const { city, now, wall, next, current } = day;
  const hijri = toHijri(wall.date);
  const maghrib = day.today.times.maghrib ?? 1080;
  const fajr = day.today.times.fajr ?? 300;
  const part = wall.minutes >= maghrib || wall.minutes < fajr ? "evening" : wall.minutes < 11 * 60 ? "morning" : "day";

  return (
    <div className="flex flex-col gap-6 animate-rise">
      {/* Greeting + dates */}
      <header className="flex items-start justify-between gap-3 pt-2">
        <div className="min-w-0">
          <p className="text-[14px] text-muted">{t(`greet.${part}`)}</p>
          <h1 className="mt-0.5 font-display text-[25px] font-medium leading-tight tracking-[-0.01em] lg:text-[32px]">
            {prefs.name ? t("greet.salamName", { name: prefs.name }) : t("greet.salam")}
          </h1>
          <p className="mt-2 text-[14px] text-ink">{formatGregorian(lang, wall.date, { weekday: true })}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[14px] text-gold-ink" title={t("date.hijriHint")}>
            <span className="tabular">{formatHijri(lang, hijri)}</span>
            <span className="text-[12px] text-muted">({t("date.hijriEstimated")})</span>
          </p>
        </div>
        <Link
          href="/settings#city"
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-[13px] font-medium text-ink hover:bg-surface-2"
          aria-label={`${t("set.city")}: ${city.name}. ${t("home.quickCity")}`}
        >
          <MapPin className="h-3.5 w-3.5 text-gold-ink" aria-hidden />
          {city.name}
        </Link>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        {/* Next prayer */}
        <section aria-labelledby="next-title" className="relative overflow-hidden rounded-[var(--radius-card)] bg-hero p-5 text-hero-ink shadow-soft lg:p-7">
          <GeoPattern opacity={0.05} className="text-hero-ink" />
          <div className="relative">
            <div className="flex items-center justify-between">
              <h2 id="next-title" className="text-[13px] font-medium uppercase tracking-[0.08em] text-hero-muted">
                {t("prayer.next")}
              </h2>
              {day.today.source === "calculated" ? (
                <Link href="/prayer" title={t("prayer.estimateTitle")}>
                  <Badge tone="hero">
                    <Info className="h-3 w-3" aria-hidden />
                    {t("prayer.estimate")}
                  </Badge>
                </Link>
              ) : (
                <Link href="/prayer" title={t(day.today.source === "official-izbih" ? "prayer.officialIzbih" : "prayer.officialDiyanet")}>
                  <Badge tone="hero">
                    <BadgeCheck className="h-3 w-3" aria-hidden />
                    {t("prayer.official")}
                  </Badge>
                </Link>
              )}
            </div>
            {next ? (
              <>
                <p className="mt-3 font-display text-[30px] font-medium leading-none">
                  {t(`prayer.${next.key}`)}
                  <span className="ml-2 align-middle text-[16px] font-normal text-hero-muted tabular">
                    {next.tomorrow ? `${t("prayer.tomorrow")} ` : ""}
                    {formatMinutes((next.tomorrow ? day.tomorrow : day.today).times[next.key] ?? 0)}
                  </span>
                </p>
                <p className="mt-4 text-[46px] font-extralight leading-none tracking-[-0.02em] tabular lg:text-[56px]" aria-live="off">
                  {formatCountdown(next.at.getTime() - now.getTime())}
                </p>
                <p className="mt-2 text-[13px] text-hero-muted">{t("prayer.until", { prayer: t(`prayer.${next.key}`) })}</p>
              </>
            ) : (
              <p className="mt-3 text-[15px]">{t("prayer.unavailable")}</p>
            )}
          </div>
        </section>

        {/* Today's schedule */}
        <Card className="p-2">
          <div className="flex items-center justify-between px-3 pb-1 pt-2">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{t("prayer.today")}</h2>
            <Link href="/prayer" className="inline-flex min-h-9 items-center gap-0.5 text-[13px] font-medium text-gold-ink">
              {t("nav.prayer")}
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <ul className="grid grid-cols-3 gap-1">
            {PRAYER_KEYS.map((k) => {
              const m = day.today.times[k];
              const isNext = next && !next.tomorrow && next.key === k;
              const isCurrent = current === k;
              const passed = m != null && zonedInstant(wall.date, m, city.timeZone) <= now && !isCurrent;
              return (
                <li
                  key={k}
                  className={cx(
                    "flex flex-col items-center rounded-2xl px-2 py-3 transition-colors",
                    isNext && "bg-gold/12 ring-1 ring-gold/40",
                    isCurrent && "bg-primary/8 dark:bg-primary/25",
                  )}
                >
                  <span className={cx("text-[12px]", isNext ? "font-semibold text-gold-ink" : "text-muted")}>{t(`prayer.${k}`)}</span>
                  <span className={cx("mt-1 text-[18px] font-medium tabular", passed ? "text-muted" : "text-ink")}>
                    {m == null ? "—" : formatMinutes(m)}
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {ramadan && (ramadan.phase === "during" || ramadan.daysUntil <= 60) ? (
        <Link href="/ramadan" className="flex items-center gap-4 rounded-[var(--radius-card)] border border-gold/40 bg-gold/10 p-4 transition-colors hover:bg-gold/15">
          <Moon className="h-6 w-6 shrink-0 text-gold-ink" aria-hidden />
          <span className="flex-1">
            <span className="block text-[15px] font-medium">
              {ramadan.phase === "during" ? t("ram.dayOf", { n: ramadan.day, total: ramadan.span.days }) : `${t("ram.untilLabel")}: ${t("ram.days", { n: ramadan.daysUntil })}`}
            </span>
            <span className="block text-[13px] text-muted">{t("nav.ramadan")} · {t(`status.${ramadan.span.startStatus}`)}</span>
          </span>
          <ChevronRight className="h-4 w-4 text-muted" aria-hidden />
        </Link>
      ) : null}

      {/* Upcoming event */}
      <section aria-labelledby="up-title">
        <SectionTitle
          id="up-title"
          action={
            <Link href="/calendar?view=upcoming" className="inline-flex min-h-9 items-center gap-0.5 text-[13px] font-medium text-gold-ink">
              {t("home.allEvents")}
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          }
        >
          {t("home.upcoming")}
        </SectionTitle>
        <Card className="p-1.5">
          {upcoming.map((o) => (
            <EventRow key={`${o.eventId}-${o.hijriYear}`} o={o} today={wall.date} />
          ))}
        </Card>
      </section>

      {/* Daily hadith and dua (only reviewed content in production builds) */}
      {hadith || dua ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {hadith ? (
            <section aria-labelledby="hd-title">
              <SectionTitle
                id="hd-title"
                action={
                  <Link href="/hadith" className="inline-flex min-h-9 items-center gap-0.5 text-[13px] font-medium text-gold-ink">
                    {t("home.more")}
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  </Link>
                }
              >
                {t("home.hadith")}
              </SectionTitle>
              <Card as="article" className="p-5">
                <blockquote className="font-display text-[17px] leading-relaxed">
                  {lang === "tr" ? "“" : "„"}
                  {hadith.text[lang]}
                  {lang === "tr" ? "”" : "“"}
                </blockquote>
                <p className="mt-3 text-[12px] text-muted">
                  {hadith.narrator[lang]} · {hadith.source}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Badge tone="primary">{t(`hadith.grade.${hadith.grading}`)}</Badge>
                  <StatusBadge status={review.status("hadith", hadith.id, hadith)} />
                </div>
              </Card>
            </section>
          ) : null}
          {dua ? (
            <section aria-labelledby="du-title">
              <SectionTitle
                id="du-title"
                action={
                  <Link href="/duas" className="inline-flex min-h-9 items-center gap-0.5 text-[13px] font-medium text-gold-ink">
                    {t("home.allDuas")}
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  </Link>
                }
              >
                {t("home.dua")}
              </SectionTitle>
              <Card as="article" className="p-5">
                <p className="arabic line-clamp-3 text-[22px] leading-[2]" lang="ar">
                  {dua.arabic}
                </p>
                <p className="mt-2 text-[15px] leading-relaxed">{dua.meaning[lang]}</p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <EvidenceBadge type={dua.evidence} />
                  <span className="text-[12px] text-muted">{dua.ref}</span>
                  <StatusBadge status={review.status("dua", dua.id, dua)} />
                </div>
                <Link href={`/duas#${dua.id}`} className="mt-3 inline-flex min-h-10 items-center text-[13px] font-medium text-primary underline-offset-4 hover:underline dark:text-gold-ink">
                  {t("home.more")}
                </Link>
              </Card>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* Quick access */}
      <section aria-labelledby="quick-title">
        <SectionTitle id="quick-title">{t("home.quick")}</SectionTitle>
        <div className="grid grid-cols-4 gap-2 sm:gap-3 lg:grid-cols-8">
          {[
            { href: "/prayer?view=month", icon: Clock, label: t("home.quickPrayer") },
            { href: "/calendar", icon: CalendarDays, label: t("home.quickCalendar") },
            { href: "/ramadan", icon: Moon, label: t("nav.ramadan") },
            { href: "/duas", icon: BookHeart, label: t("nav.duas") },
            { href: "/tasbih", icon: CircleDot, label: t("nav.tasbih") },
            { href: "/tracker", icon: NotebookPen, label: t("nav.tracker") },
            { href: "/settings/notifications", icon: Bell, label: t("nav.notifications") },
            { href: "/settings#city", icon: MapPin, label: t("home.quickCity") },
          ].map(({ href, icon: Icon, label }) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-24 flex-col items-start justify-between gap-2 rounded-2xl border border-border bg-surface p-3 shadow-soft transition-colors hover:bg-surface-2"
            >
              <Icon className="h-5 w-5 text-primary dark:text-gold-ink" aria-hidden />
              <span className="text-[12px] font-medium leading-snug text-ink sm:text-[13px]">{label}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-6 pt-2" aria-busy="true">
      <Skeleton className="h-24 w-3/4" />
      <Skeleton className="h-48 w-full rounded-[var(--radius-card)]" />
      <Skeleton className="h-40 w-full rounded-[var(--radius-card)]" />
    </div>
  );
}
