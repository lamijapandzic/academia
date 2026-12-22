"use client";

import { Bell, BookHeart, ChevronRight, Moon, NotebookPen, Sunrise, Sunset } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { prayerDay } from "@/lib/domain/prayer";
import { ramadanInfo } from "@/lib/domain/ramadan";
import { addDays, formatMinutes, zonedInstant } from "@/lib/domain/time";
import { formatCountdown, formatGregorian, formatHijri } from "@/lib/i18n/format";
import { toHijri } from "@/lib/domain/hijri";
import { useOverrides } from "@/lib/content-status";
import { useT } from "@/lib/prefs";
import { useDay } from "@/lib/use-day";
import { GeoPattern } from "./pattern";
import { Badge, Card, SectionTitle, Skeleton, cx } from "./ui";

export function RamadanView() {
  const { t, lang } = useT();
  const day = useDay();
  const overrides = useOverrides();
  const today = day?.wall.date;
  const city = day?.city;
  const official = day?.official ?? null;
  const info = useMemo(() => (today && city ? ramadanInfo(today, city.country, overrides) : null), [today, city, overrides]);
  const table = useMemo(() => {
    if (!info || !city) return [];
    return Array.from({ length: info.span.days }, (_, i) => {
      const d = addDays(info.span.start, i);
      const p = prayerDay(city, d, official);
      return { n: i + 1, date: d, sehur: p.times.fajr, iftar: p.times.maghrib, official: p.source !== "calculated" };
    });
  }, [info, city, official]);

  if (!day || !info || !city || !today) return <Skeleton className="mt-2 h-96 w-full rounded-[var(--radius-card)]" />;

  const { span } = info;
  const estimated = span.startStatus === "estimated" || span.endStatus === "estimated";

  // Countdown target during Ramadan: end of sehur (fajr), then iftar (maghrib), then tomorrow's sehur.
  let countdown: { label: string; at: Date } | null = null;
  if (info.phase === "during") {
    const tz = city.timeZone;
    const fajr = day.today.times.fajr;
    const maghrib = day.today.times.maghrib;
    if (fajr != null && day.now < zonedInstant(today, fajr, tz)) countdown = { label: t("ram.sehurEnds"), at: zonedInstant(today, fajr, tz) };
    else if (maghrib != null && day.now < zonedInstant(today, maghrib, tz)) countdown = { label: t("ram.iftarIn"), at: zonedInstant(today, maghrib, tz) };
    else if (today < span.end && day.tomorrow.times.fajr != null) countdown = { label: t("ram.sehurEnds"), at: zonedInstant(addDays(today, 1), day.tomorrow.times.fajr, tz) };
  }

  return (
    <div className="flex flex-col gap-6 animate-rise">
      <header className="relative overflow-hidden rounded-[var(--radius-card)] bg-hero p-6 text-hero-ink shadow-soft lg:p-8">
        <GeoPattern opacity={0.05} className="text-hero-ink" />
        <div className="relative">
          <Moon className="h-6 w-6 text-gold" aria-hidden />
          <h1 className="mt-3 font-display text-[30px] font-medium leading-tight">{t("ram.title")}</h1>
          {info.phase === "before" ? (
            <>
              <p className="mt-4 text-[15px] text-hero-muted">{t("ram.untilLabel")}</p>
              <p className="font-display text-[44px] font-medium leading-none tabular">{t("ram.days", { n: info.daysUntil })}</p>
              <p className="mt-3 text-[15px]">
                {t("ram.startsOn", { date: formatGregorian(lang, span.start, { weekday: true }) })}
              </p>
            </>
          ) : (
            <>
              <p className="mt-4 text-[15px] text-hero-muted">{t("ram.dayOf", { n: info.day, total: span.days })}</p>
              {countdown ? (
                <>
                  <p className="mt-3 text-[14px] text-hero-muted">{countdown.label}</p>
                  <p className="text-[48px] font-light leading-none tabular" aria-live="off">
                    {formatCountdown(countdown.at.getTime() - day.now.getTime())}
                  </p>
                </>
              ) : null}
            </>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-[13px] text-hero-muted tabular">{formatHijri(lang, toHijri(span.start))}</span>
            <Badge tone="hero">{t(`status.${span.startStatus}`)}</Badge>
          </div>
        </div>
      </header>

      {estimated ? (
        <p className="rounded-2xl border border-border bg-surface-2 p-4 text-[13px] leading-relaxed text-muted">{t("ram.estimateNote")}</p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="flex flex-col gap-6">
          {info.phase === "during" ? (
            <section aria-labelledby="r-today">
              <SectionTitle id="r-today">{t("ram.today")}</SectionTitle>
              <Card className="grid grid-cols-2 divide-x divide-border">
                <div className="p-5">
                  <p className="flex items-center gap-1.5 text-[13px] text-muted">
                    <Sunrise className="h-4 w-4" aria-hidden />
                    {t("ram.sehur")}
                  </p>
                  <p className="mt-1 text-[28px] font-light tabular">{day.today.times.fajr != null ? formatMinutes(day.today.times.fajr) : "—"}</p>
                </div>
                <div className="p-5">
                  <p className="flex items-center gap-1.5 text-[13px] text-muted">
                    <Sunset className="h-4 w-4" aria-hidden />
                    {t("ram.iftar")}
                  </p>
                  <p className="mt-1 text-[28px] font-light tabular">{day.today.times.maghrib != null ? formatMinutes(day.today.times.maghrib) : "—"}</p>
                </div>
              </Card>
              {info.lastTen ? <p className="mt-3 px-1 text-[13px] leading-relaxed text-muted">{t("ram.lastTenNote")}</p> : null}
            </section>
          ) : null}

          <section aria-labelledby="r-links">
            <SectionTitle id="r-links">{t("ram.prepare")}</SectionTitle>
            <Card className="divide-y divide-border overflow-hidden">
              {[
                { href: "/duas?c=iftar", icon: BookHeart, label: t("ram.iftarDua") },
                { href: "/duas?c=ramadan", icon: BookHeart, label: t("ram.duas") },
                { href: "/calendar/laylat-al-qadr", icon: Moon, label: t("ram.qadr") },
                { href: "/tracker", icon: NotebookPen, label: t("ram.tracker") },
                { href: "/settings/notifications", icon: Bell, label: t("ram.notifications") },
              ].map(({ href, icon: Icon, label }) => (
                <Link key={href} href={href} className="flex min-h-14 items-center gap-3 px-5 text-[15px] hover:bg-surface-2">
                  <Icon className="h-4 w-4 shrink-0 text-gold-ink" aria-hidden />
                  <span className="flex-1">{label}</span>
                  <ChevronRight className="h-4 w-4 text-muted" aria-hidden />
                </Link>
              ))}
            </Card>
          </section>
        </div>

        <section aria-labelledby="r-table">
          <SectionTitle id="r-table">{t("ram.timetable", { city: city.name })}</SectionTitle>
          <Card className="overflow-hidden">
            <table className="w-full text-[14px]">
              <caption className="sr-only">{t("ram.timetable", { city: city.name })}</caption>
              <thead>
                <tr className="border-b border-border text-left text-[12px] text-muted">
                  <th scope="col" className="px-4 py-2.5 font-medium">{t("ram.dayCol")}</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">{t("ram.dateCol")}</th>
                  <th scope="col" className="px-2 py-2.5 text-right font-medium">{t("ram.sehur")}</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">{t("ram.iftar")}</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r) => {
                  const isToday = r.date === today;
                  const lastTen = r.n > span.days - 10;
                  return (
                    <tr key={r.date} aria-current={isToday ? "date" : undefined} className={cx("border-b border-border last:border-0", isToday && "bg-primary/10 font-medium dark:bg-gold/15", r.date < today && "text-muted")}>
                      <td className="px-4 py-2 tabular">
                        {r.n}
                        {lastTen ? <span className="ml-1.5 text-gold-ink" title={t("ram.lastTen")} aria-label={t("ram.lastTen")}>✦</span> : null}
                      </td>
                      <td className="px-2 py-2">{formatGregorian(lang, r.date, { year: false })}</td>
                      <td className="px-2 py-2 text-right tabular">{r.sehur != null ? formatMinutes(r.sehur) : "—"}</td>
                      <td className="px-4 py-2 text-right tabular">{r.iftar != null ? formatMinutes(r.iftar) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
          <p className="mt-3 px-1 text-[12px] leading-relaxed text-muted">{table.length && table.every((r) => r.official) ? t(city.country === "BA" ? "ram.tableNoteIzbih" : "ram.tableNoteDiyanet") : t("ram.tableNote")}</p>
        </section>
      </div>
    </div>
  );
}
