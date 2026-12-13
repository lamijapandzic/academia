import type { Lang } from "@/content/types";
import type { HijriDate } from "@/lib/domain/hijri";
import { parseISODate, weekdayOf } from "@/lib/domain/time";
import { GREGORIAN_MONTHS, HIJRI_MONTHS, MESSAGES, WEEKDAYS, type MessageKey } from "./messages";

export function translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  let s: string = MESSAGES[lang][key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

/** "13. decembar 2026." / "13 Aralık 2026" */
export function formatGregorian(lang: Lang, date: string, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const { year, month, day } = parseISODate(date);
  const m = GREGORIAN_MONTHS[lang][month - 1];
  const wd = opts.weekday ? WEEKDAYS[lang][weekdayOf(date)] : null;
  const showYear = opts.year ?? true;
  if (lang === "bs") {
    const core = `${day}. ${m}${showYear ? ` ${year}.` : ""}`;
    return wd ? `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${core}` : core;
  }
  const core = `${day} ${m}${showYear ? ` ${year}` : ""}`;
  return wd ? `${core} ${wd}` : core;
}

/** "4. redžeb 1448." / "4 Recep 1448" */
export function formatHijri(lang: Lang, h: HijriDate, opts: { year?: boolean } = {}): string {
  const m = HIJRI_MONTHS[lang][h.month - 1];
  const showYear = opts.year ?? true;
  return lang === "bs" ? `${h.day}. ${m}${showYear ? ` ${h.year}.` : ""}` : `${h.day} ${m}${showYear ? ` ${h.year}` : ""}`;
}

/**
 * An instant (ISO timestamp) in the viewer's local time: "13. decembar 2026. 12:44".
 * Built from our own month names, because browsers do not all ship Bosnian locale data.
 */
export function formatTimestamp(lang: Lang, at: string, opts: { seconds?: boolean } = {}): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(at))
      .map((p) => [p.type, p.value]),
  );
  const time = `${parts.hour}:${parts.minute}${opts.seconds ? `:${parts.second}` : ""}`;
  return `${formatGregorian(lang, `${parts.year}-${parts.month}-${parts.day}`)} ${time}`;
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
