"use client";

import { BadgeCheck, ChevronLeft, ChevronRight, Info, MapPin } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { toHijri } from "@/lib/domain/hijri";
import { OFFICIAL_SOURCE_URL, type OfficialTimes } from "@/lib/domain/official-times";
import { prayerDay } from "@/lib/domain/prayer";
import { PRAYER_KEYS } from "@/lib/domain/prayer-calc";
import { addDays, daysInMonth, formatMinutes, parseISODate, toISODate, weekdayOf } from "@/lib/domain/time";
import { formatCountdown, formatGregorian, formatHijri } from "@/lib/i18n/format";
import { GREGORIAN_MONTHS, WEEKDAYS_SHORT } from "@/lib/i18n/messages";
import { useT } from "@/lib/prefs";
import { useDay } from "@/lib/use-day";
import { Card, cx, Segmented, Skeleton } from "./ui";

type View = "day" | "month";

export function PrayerView() {
  const { t, lang } = useT();
  const day = useDay();
  const params = useSearchParams();
  const router = useRouter();
  const view: View = params.get("view") === "month" ? "month" : "day";
  const [offsetDays, setOffsetDays] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);

  const selectedDate = day ? addDays(day.wall.date, offsetDays) : null;
  const official = day?.official ?? null;
  const selected = useMemo(() => (day && selectedDate ? prayerDay(day.city, selectedDate, official) : null), [day?.city, selectedDate, official]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!day || !selected || !selectedDate) {
    return (
      <div className="flex flex-col gap-4 pt-2" aria-busy="true">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-80 w-full rounded-[var(--radius-card)]" />
      </div>
    );
  }

  const isToday = offsetDays === 0;
  const setView = (v: View) => router.replace(v === "month" ? "/prayer?view=month" : "/prayer", { scroll: false });

  return (
    <div className="flex flex-col gap-5 animate-rise">
      <header className="flex items-end justify-between gap-3 pt-2">
        <div>
          <h1 className="font-display text-[28px] font-medium leading-tight">{t("nav.prayer")}</h1>
          <Link href="/settings#city" className="mt-1 inline-flex min-h-8 items-center gap-1.5 text-[14px] text-muted hover:text-ink">
            <MapPin className="h-3.5 w-3.5 text-gold-ink" aria-hidden />
            {day.city.name}, {t(`country.${day.city.country}`)}
            <span className="sr-only">— {t("prayer.changeCity")}</span>
          </Link>
        </div>
        <Segmented
          label={t("nav.prayer")}
          value={view}
          onChange={setView}
          options={[
            { value: "day", label: t("prayer.daily") },
            { value: "month", label: t("prayer.month") },
          ]}
        />
      </header>

      {selected.source === "calculated" ? (
        <aside className="flex gap-3 rounded-2xl border border-gold/35 bg-gold/8 p-4" aria-label={t("prayer.estimateTitle")}>
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-ink" aria-hidden />
          <div>
            <p className="text-[14px] font-semibold text-ink">{t("prayer.estimateTitle")}</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              {day.officialStatus === "loading" ? t("prayer.officialLoading") : t("prayer.estimateBody", { method: selected.method })}
            </p>
          </div>
        </aside>
      ) : (
        <aside className="flex gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-4 dark:bg-primary/15" aria-label={t("prayer.officialTitle")}>
          <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary dark:text-gold-ink" aria-hidden />
          <div>
            <p className="text-[14px] font-semibold text-ink">{t("prayer.officialTitle")}</p>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              {t(selected.source === "official-izbih" ? "prayer.officialIzbih" : "prayer.officialDiyanet")}{" "}
              <a
                href={OFFICIAL_SOURCE_URL[day.city.official.provider]}
                target="_blank"
                rel="noopener noreferrer"
                className="text-ink underline underline-offset-2"
              >
                {OFFICIAL_SOURCE_URL[day.city.official.provider].replace("https://", "")}
              </a>
            </p>
          </div>
        </aside>
      )}

      {view === "day" ? (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-2 py-2">
            <button type="button" onClick={() => setOffsetDays((d) => d - 1)} aria-label={t("cal.prev")} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
            <button type="button" onClick={() => setOffsetDays(0)} className="min-h-11 rounded-xl px-3 text-center">
              <span className="block text-[15px] font-medium">{formatGregorian(lang, selectedDate, { weekday: true })}</span>
              <span className="block text-[12px] text-gold-ink tabular">{formatHijri(lang, toHijri(selectedDate))}</span>
              <span className="sr-only">. {t("cal.today")}</span>
            </button>
            <button type="button" onClick={() => setOffsetDays((d) => d + 1)} aria-label={t("cal.next")} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <ul>
            {PRAYER_KEYS.map((k) => {
              const m = selected.times[k];
              const isNext = isToday && day.next && !day.next.tomorrow && day.next.key === k;
              const isCurrent = isToday && day.current === k;
              return (
                <li
                  key={k}
                  className={cx(
                    "flex min-h-16 items-center justify-between border-b border-border px-5 last:border-b-0",
                    isNext && "bg-gold/10",
                    isCurrent && "bg-primary/6 dark:bg-primary/20",
                  )}
                >
                  <span className="flex flex-col">
                    <span className={cx("text-[16px]", isNext || isCurrent ? "font-semibold" : "font-medium")}>{t(`prayer.${k}`)}</span>
                    {isCurrent ? <span className="text-[12px] text-primary dark:text-gold-ink">{t("prayer.current")}</span> : null}
                    {isNext && day.next ? (
                      <span className="text-[12px] text-gold-ink tabular">−{formatCountdown(day.next.at.getTime() - day.now.getTime())}</span>
                    ) : null}
                  </span>
                  <span className="text-[22px] tabular">{m == null ? "—" : formatMinutes(m)}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      ) : (
        <MonthTable
          cityToday={day.wall.date}
          monthOffset={monthOffset}
          setMonthOffset={setMonthOffset}
          city={day.city}
          official={official}
        />
      )}
    </div>
  );
}

function MonthTable({
  cityToday,
  monthOffset,
  setMonthOffset,
  city,
  official,
}: {
  official: OfficialTimes | null;
  cityToday: string;
  monthOffset: number;
  setMonthOffset: (fn: (n: number) => number) => void;
  city: NonNullable<ReturnType<typeof useDay>>["city"];
}) {
  const { t, lang } = useT();
  const base = parseISODate(cityToday);
  const idx = base.year * 12 + (base.month - 1) + monthOffset;
  const year = Math.floor(idx / 12);
  const month = (idx % 12) + 1;
  const rows = useMemo(() => {
    const n = daysInMonth(year, month);
    return Array.from({ length: n }, (_, i) => prayerDay(city, toISODate(year, month, i + 1), official));
  }, [city, year, month, official]);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-border px-2 py-2">
        <button type="button" onClick={() => setMonthOffset((n) => n - 1)} aria-label={t("prayer.prevMonth")} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <h2 className="text-[15px] font-semibold capitalize">
          {GREGORIAN_MONTHS[lang][month - 1]} {year}
        </h2>
        <button type="button" onClick={() => setMonthOffset((n) => n + 1)} aria-label={t("prayer.nextMonth")} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
          <ChevronRight className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[340px] border-collapse text-[12px] sm:text-[13px]">
          <caption className="sr-only">
            {t("prayer.monthly")} — {city.name}, {GREGORIAN_MONTHS[lang][month - 1]} {year}
          </caption>
          <thead>
            <tr className="text-muted">
              <th scope="col" className="px-2 py-2 text-left font-medium">{t("prayer.date")}</th>
              {PRAYER_KEYS.map((k) => (
                <th key={k} scope="col" className="px-1 py-2 text-center font-medium">
                  {t(`prayer.${k}`).split(" ")[0]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const d = parseISODate(r.date).day;
              const isToday = r.date === cityToday;
              const friday = weekdayOf(r.date) === 5;
              return (
                <tr key={r.date} aria-current={isToday ? "date" : undefined} className={cx("border-t border-border", isToday && "bg-gold/12 font-semibold", !isToday && friday && "bg-primary/4 dark:bg-primary/10")}>
                  <th scope="row" className="whitespace-nowrap px-2 py-2 text-left font-normal">
                    <span className="tabular">{d}.</span> <span className="text-muted">{WEEKDAYS_SHORT[lang][weekdayOf(r.date)]}</span>
                    <span className="ml-1 text-[10px] text-gold-ink tabular">{toHijri(r.date).day}</span>
                    {r.source === "calculated" ? (
                      <>
                        <span aria-hidden className="ml-0.5 text-gold-ink">*</span>
                        <span className="sr-only"> ({t("prayer.estimate")})</span>
                      </>
                    ) : null}
                  </th>
                  {PRAYER_KEYS.map((k) => (
                    <td key={k} className="px-1 py-2 text-center tabular">
                      {r.times[k] == null ? "—" : formatMinutes(r.times[k]!)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.some((r) => r.source === "calculated") ? (
        <p className="border-t border-border px-4 py-3 text-[12px] leading-relaxed text-muted">{t("prayer.monthEstimateNote")}</p>
      ) : null}
    </Card>
  );
}
