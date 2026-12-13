"use client";

import { ChevronRight, Moon, Sparkles, Star, Sun } from "lucide-react";
import Link from "next/link";
import { EVENT_CONTENT } from "@/content/events";
import { eventDef, type Occurrence } from "@/lib/domain/events";
import { toHijri } from "@/lib/domain/hijri";
import { diffDays } from "@/lib/domain/time";
import { formatGregorian, formatHijri } from "@/lib/i18n/format";
import { useT } from "@/lib/prefs";
import { Badge } from "./ui";

export function useOccurrenceLabels() {
  const { t, lang } = useT();
  return {
    when(o: Occurrence, today: string) {
      if (o.start <= today && today <= o.end && o.start !== o.end) return t("date.ongoing");
      const d = diffDays(today, o.start);
      if (d === 0) return o.night ? t("date.tonight") : t("date.todayLabel");
      if (d === 1) return t("date.inOneDay");
      return t("date.inDays", { n: d });
    },
    date(o: Occurrence, opts: { year?: boolean } = {}) {
      if (o.night) return t("date.evening", { date: formatGregorian(lang, o.start, { weekday: true, year: opts.year }) });
      if (o.start === o.end) return formatGregorian(lang, o.start, { weekday: true, year: opts.year });
      return t("date.range", { from: formatGregorian(lang, o.start, { year: false }), to: formatGregorian(lang, o.end, { year: opts.year }) });
    },
    hijri(o: Occurrence) {
      return o.night
        ? formatHijri(lang, o.hijri)
        : o.start === o.end
          ? formatHijri(lang, toHijri(o.start))
          : `${formatHijri(lang, toHijri(o.start), { year: false })} – ${formatHijri(lang, toHijri(o.end))}`;
    },
  };
}

export function EventIcon({ id, className }: { id: string; className?: string }) {
  const def = eventDef(id);
  const Icon = def?.category === "night" ? Moon : def?.category === "holiday" ? Star : def?.category === "fasting" ? Sun : Sparkles;
  return <Icon className={className} aria-hidden />;
}

export function EventRow({ o, today, compact }: { o: Occurrence; today: string; compact?: boolean }) {
  const { t, lang } = useT();
  const labels = useOccurrenceLabels();
  const c = EVENT_CONTENT[o.eventId];
  return (
    <Link
      href={`/calendar/${o.eventId}`}
      className="group flex items-center gap-3 rounded-2xl px-3 py-3 transition-colors hover:bg-surface-2"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/8 text-primary dark:bg-gold/10 dark:text-gold-ink">
        <EventIcon id={o.eventId} className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium leading-snug text-ink">{c.name[lang]}</span>
        <span className="block text-[13px] leading-snug text-muted">
          {labels.date(o, { year: !compact })}
          {compact ? null : <span className="tabular"> · {labels.hijri(o)}</span>}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-[12px] font-medium text-gold-ink tabular">{labels.when(o, today)}</span>
        {o.status === "estimated" ? <Badge>{t("status.estimated")}</Badge> : <Badge tone="primary">{t(`status.${o.status}`)}</Badge>}
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}
