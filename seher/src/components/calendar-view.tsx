"use client";

import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { EVENT_CONTENT, MON_THU } from "@/content/events";
import { isMonThu, isWhiteDay, occurrencesForHijriYear, occurrencesOn, upcomingOccurrences } from "@/lib/domain/events";
import { toHijri } from "@/lib/domain/hijri";
import { daysInMonth, parseISODate, toISODate, weekdayOf } from "@/lib/domain/time";
import { formatGregorian, formatHijri } from "@/lib/i18n/format";
import { GREGORIAN_MONTHS, HIJRI_MONTHS, WEEKDAYS_SHORT } from "@/lib/i18n/messages";
import { useOverrides } from "@/lib/content-status";
import { useT } from "@/lib/prefs";
import { useDay } from "@/lib/use-day";
import { EventRow } from "./event-row";
import { Card, cx, Segmented, Skeleton } from "./ui";

type View = "month" | "year" | "upcoming";

export function CalendarView() {
  const { t } = useT();
  const day = useDay();
  const params = useSearchParams();
  const router = useRouter();
  const v = params.get("view");
  const view: View = v === "year" || v === "upcoming" ? v : "month";

  if (!day) {
    return (
      <div className="flex flex-col gap-4 pt-2" aria-busy="true">
        <Skeleton className="h-10 w-52" />
        <Skeleton className="h-96 w-full rounded-[var(--radius-card)]" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 animate-rise">
      <header className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-tight">{t("cal.title")}</h1>
          <p className="mt-1 text-[14px] text-muted">{t("cal.country", { country: t(`country.${day.city.country}`) })}</p>
        </div>
        <Segmented
          label={t("cal.title")}
          value={view}
          onChange={(nv) => router.replace(nv === "month" ? "/calendar" : `/calendar?view=${nv}`, { scroll: false })}
          options={[
            { value: "month", label: t("cal.month") },
            { value: "year", label: t("cal.year") },
            { value: "upcoming", label: t("cal.upcoming") },
          ]}
        />
      </header>

      <p className="flex gap-2 text-[13px] leading-relaxed text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-ink" aria-hidden />
        {t("cal.statusNote")}
      </p>

      {view === "month" ? <MonthView today={day.wall.date} country={day.city.country} /> : null}
      {view === "year" ? <YearView today={day.wall.date} country={day.city.country} /> : null}
      {view === "upcoming" ? <UpcomingView today={day.wall.date} country={day.city.country} /> : null}
    </div>
  );
}

type Country = NonNullable<ReturnType<typeof useDay>>["city"]["country"];

function MonthView({ today, country }: { today: string; country: Country }) {
  const overrides = useOverrides();
  const { t, lang } = useT();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(today);
  const base = parseISODate(today);
  const idx = base.year * 12 + base.month - 1 + offset;
  const year = Math.floor(idx / 12);
  const month = (idx % 12) + 1;

  const cells = useMemo(() => {
    const n = daysInMonth(year, month);
    const first = toISODate(year, month, 1);
    const lead = (weekdayOf(first) + 6) % 7; // Monday-first
    const days = Array.from({ length: n }, (_, i) => {
      const date = toISODate(year, month, i + 1);
      return { date, hijri: toHijri(date), events: occurrencesOn(date, country, overrides).filter((o) => o.eventId !== "white-days"), white: isWhiteDay(date), monThu: isMonThu(date) };
    });
    return { lead, days };
  }, [year, month, country, overrides]);

  const hFirst = cells.days[0].hijri;
  const hLast = cells.days[cells.days.length - 1].hijri;
  const hijriRange =
    hFirst.month === hLast.month
      ? formatHijri(lang, hFirst, { year: true }).replace(/^\d+\.? /, "")
      : `${HIJRI_MONTHS[lang][hFirst.month - 1]} – ${HIJRI_MONTHS[lang][hLast.month - 1]} ${hLast.year}${lang === "bs" ? "." : ""}`;

  const sel = useMemo(() => {
    const events = occurrencesOn(selected, country, overrides);
    return { events, white: isWhiteDay(selected), monThu: isMonThu(selected) };
  }, [selected, country, overrides]);
  const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];

  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <Card className="p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" onClick={() => setOffset((o) => o - 1)} aria-label={t("cal.prev")} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>
          <div className="text-center">
            <h2 className="text-[16px] font-semibold capitalize">
              {GREGORIAN_MONTHS[lang][month - 1]} {year}
            </h2>
            <p className="text-[12px] text-gold-ink">{hijriRange}</p>
          </div>
          <button type="button" onClick={() => setOffset((o) => o + 1)} aria-label={t("cal.next")} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center" role="group" aria-label={`${GREGORIAN_MONTHS[lang][month - 1]} ${year}`}>
          {weekdayOrder.map((w) => (
            <div key={w} aria-hidden className="pb-1 text-[11px] font-medium uppercase text-muted">
              {WEEKDAYS_SHORT[lang][w]}
            </div>
          ))}
          {Array.from({ length: cells.lead }, (_, i) => (
            <div key={`l${i}`} />
          ))}
          {cells.days.map((c) => {
            const isToday = c.date === today;
            const isSel = c.date === selected;
            const hasEvent = c.events.length > 0;
            return (
              <button
                key={c.date}
                type="button"
                aria-pressed={isSel}
                aria-current={isToday ? "date" : undefined}
                onClick={() => setSelected(c.date)}
                className={cx(
                  "relative flex aspect-square min-h-11 flex-col items-center justify-center rounded-xl text-[15px] transition-colors duration-150",
                  isSel ? "bg-primary text-primary-ink" : c.white ? "bg-surface-2 hover:bg-border/60" : "hover:bg-surface-2",
                  isToday && !isSel && "ring-1 ring-gold",
                )}
              >
                <span className="sr-only">{`${formatGregorian(lang, c.date, { weekday: true })}, ${formatHijri(lang, c.hijri)}${hasEvent ? `, ${c.events.map((e) => EVENT_CONTENT[e.eventId].name[lang]).join(", ")}` : ""}`}</span>
                <span aria-hidden className={cx("tabular leading-none", isToday && "font-semibold")}>{parseISODate(c.date).day}</span>
                <span aria-hidden className={cx("mt-1 text-[10px] leading-none tabular", isSel ? "text-primary-ink/80" : "text-muted")}>{c.hijri.day}</span>
                <span className="absolute bottom-1 flex gap-0.5">
                  {hasEvent ? <span className={cx("h-1.5 w-1.5 rounded-full", isSel ? "bg-primary-ink" : "bg-gold")} /> : null}
                  {c.monThu && !hasEvent ? <span className={cx("h-1 w-1 rounded-full", isSel ? "bg-primary-ink/60" : "bg-muted/50")} /> : null}
                </span>
              </button>
            );
          })}
        </div>
        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[12px] text-muted">
          <li className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-gold" aria-hidden />{t("cal.legendEvent")}</li>
          <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-surface-2 ring-1 ring-border" aria-hidden />{t("cal.legendWhite")}</li>
          <li className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-muted/50" aria-hidden />{t("cal.legendMonThu")}</li>
        </ul>
      </Card>

      <Card className="p-2" as="section">
        <div className="px-3 pb-2 pt-3">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-muted">{t("cal.selectedDay")}</p>
          <p className="mt-1 text-[16px] font-medium">{formatGregorian(lang, selected, { weekday: true })}</p>
          <p className="text-[13px] text-gold-ink tabular">{formatHijri(lang, toHijri(selected))}</p>
        </div>
        {sel.events.filter((o) => o.eventId !== "white-days").map((o) => (
          <EventRow key={`${o.eventId}-${o.hijriYear}`} o={o} today={today} compact />
        ))}
        {sel.white ? (
          <Link href="/calendar/white-days" className="block rounded-2xl px-3 py-2.5 text-[14px] text-ink hover:bg-surface-2">
            {t("cal.whiteNote")}
          </Link>
        ) : null}
        {sel.monThu ? (
          <p className="px-3 py-2.5 text-[14px] text-muted" title={MON_THU.evidence.map((e) => e.ref).join("; ")}>
            {t("cal.monThuNote")} <span className="text-[12px]">({MON_THU.evidence.map((e) => e.ref).join("; ")})</span>
          </p>
        ) : null}
        {!sel.events.some((o) => o.eventId !== "white-days") && !sel.white && !sel.monThu ? (
          <p className="px-3 py-3 text-[14px] text-muted">{t("cal.noEvents")}</p>
        ) : null}
      </Card>
    </div>
  );
}

function YearView({ today, country }: { today: string; country: Country }) {
  const overrides = useOverrides();
  const { t, lang } = useT();
  const [hy, setHy] = useState(() => toHijri(today).year);
  const list = useMemo(() => occurrencesForHijriYear(hy, country, overrides).filter((o) => o.eventId !== "white-days"), [hy, country, overrides]);
  const byMonth = useMemo(() => {
    const m = new Map<number, typeof list>();
    for (const o of list) m.set(o.hijri.month, [...(m.get(o.hijri.month) ?? []), o]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [list]);

  return (
    <Card className="p-2 sm:p-3">
      <div className="mb-2 flex items-center justify-between px-1">
        <button type="button" onClick={() => setHy((y) => y - 1)} aria-label={t("cal.prev")} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <h2 className="font-display text-[20px] font-medium tabular">{t("cal.hijriYear", { year: hy })}</h2>
        <button type="button" onClick={() => setHy((y) => y + 1)} aria-label={t("cal.next")} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </div>
      {byMonth.map(([m, items]) => (
        <section key={m} aria-label={HIJRI_MONTHS[lang][m - 1]} className="border-t border-border pt-2 first:border-t-0">
          <h3 className="px-3 pt-2 text-[12px] font-semibold uppercase tracking-[0.08em] text-gold-ink">{HIJRI_MONTHS[lang][m - 1]}</h3>
          {items.map((o) => (
            <EventRow key={`${o.eventId}-${o.hijriYear}`} o={o} today={today} />
          ))}
        </section>
      ))}
    </Card>
  );
}

function UpcomingView({ today, country }: { today: string; country: Country }) {
  const overrides = useOverrides();
  const list = useMemo(() => upcomingOccurrences(today, country, 370, { overrides }), [today, country, overrides]);
  return (
    <Card className="p-1.5">
      {list.map((o) => (
        <EventRow key={`${o.eventId}-${o.hijriYear}`} o={o} today={today} />
      ))}
    </Card>
  );
}
