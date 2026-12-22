/**
 * Notification planning (pure). Given a device's preferences and "now", the
 * planner returns every notification due within the horizon, each with a
 * stable dedupe key. The server stores them as jobs; `reconcile` diffs a new
 * plan against stored jobs so re-planning never duplicates and date changes
 * reschedule. Nothing here depends on the app being open.
 */
import { renderTemplate, EVENT_FORMS, TEMPLATES, templateCategory } from "@/content/notification-templates";
import { templateContent } from "@/content/registry";
import { effectiveStatus, NONE_PUBLISHED, reviewKey, visibleStatus, type Published } from "@/content/review";
import type { Lang } from "@/content/types";
import { HADITHS } from "@/content/hadiths";
import { CORE_DUAS } from "@/content/duas";
import { HIJRI_MONTHS, MESSAGES, WEEKDAYS } from "@/lib/i18n/messages";
import { cityById } from "./cities";
import { itemForDate } from "./daily";
import { isRamadanDay } from "./ramadan";
import { eventDef, occurrencesForHijriYear, type VerifiedDate } from "./events";
import { toHijri } from "./hijri";
import { QUIET_HOURS_EXEMPT, type NotificationCategory, type NotificationPrefs } from "./notification-prefs";
import type { OfficialTimes } from "./official-times";
import { prayerDay } from "./prayer";
import type { PrayerKey } from "./prayer-calc";
import { addDays, diffDays, formatMinutes, wallClock, weekdayOf, zonedInstant } from "./time";

export interface PlannedJob {
  key: string;
  category: NotificationCategory;
  eventSlug: string | null;
  hijriYear: number | null;
  sendAt: Date;
  payload: { title: string; body: string; url: string; tag: string };
}

export interface PlanOptions {
  now: Date;
  horizonDays?: number;
  overrides?: VerifiedDate[];
  mode?: "preview" | "production";
  /** Reviewer-published content (key → checksum) from the database. */
  published?: Published;
  /**
   * Official timetable of the device's city. When the option is present (server
   * planning), prayer, sehur and iftar reminders are planned only for dates the
   * official table covers: never at estimated times. Omitted: estimate (tests).
   */
  official?: OfficialTimes | null;
}

const SEHUR_MINUTES_BEFORE = 45;
const EVENT_HOUR = 9 * 60;

function truncate(s: string, n = 160) {
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;
}

function inQuiet(minutes: number, q: { start: number; end: number }): boolean {
  if (q.start === q.end) return false;
  return q.start < q.end ? minutes >= q.start && minutes < q.end : minutes >= q.start || minutes < q.end;
}

/** Applies quiet hours: moves the local time to the end of the quiet window. */
export function applyQuietHours(
  date: string,
  minutes: number,
  quiet: NotificationPrefs["quietHours"],
): { date: string; minutes: number } {
  if (!quiet || !inQuiet(minutes, quiet)) return { date, minutes };
  // Window wraps midnight and we're in the evening part → end is tomorrow.
  const nextDay = quiet.start > quiet.end && minutes >= quiet.start;
  return { date: nextDay ? addDays(date, 1) : date, minutes: quiet.end };
}

export function planNotifications(deviceId: string, prefs: NotificationPrefs, opts: PlanOptions): PlannedJob[] {
  const city = cityById(prefs.cityId);
  if (!city) return [];
  const lang: Lang = prefs.lang;
  const mode = opts.mode ?? "preview";
  const published = opts.published ?? NONE_PUBLISHED;
  const horizon = opts.horizonDays ?? 3;
  const now = opts.now;
  const today = wallClock(now, city.timeZone).date;
  const end = new Date(now.getTime() + horizon * 86400000);
  const jobs: PlannedJob[] = [];
  const on = (c: NotificationCategory) => prefs.categories[c];

  const push = (
    tplId: string,
    vars: Record<string, string | number>,
    at: { date: string; minutes: number },
    meta: { ref: string; url: string; eventSlug?: string; hijriYear?: number },
  ) => {
    const tpl = TEMPLATES[tplId];
    if (!visibleStatus(tpl.status === "published" ? "published" : effectiveStatus(published, reviewKey("template", tplId), templateContent(tplId), tpl.status), mode)) return;
    const category = templateCategory(tplId);
    const slot = QUIET_HOURS_EXEMPT.includes(category) ? at : applyQuietHours(at.date, at.minutes, prefs.quietHours);
    const sendAt = zonedInstant(slot.date, slot.minutes, city.timeZone);
    if (sendAt <= now || sendAt > end) return;
    const text = renderTemplate(tplId, lang, vars);
    jobs.push({
      key: `${deviceId}|${category}|${meta.ref}|${tplId}`,
      category,
      eventSlug: meta.eventSlug ?? null,
      hijriYear: meta.hijriYear ?? null,
      sendAt,
      payload: { ...text, url: meta.url, tag: `${category}:${meta.ref}` },
    });
  };

  // ── Calendar events ────────────────────────────────────────────────────
  if (on("event") || prefs.custom.length) {
    const hy = toHijri(today).year;
    const occs = [hy - 1, hy, hy + 1].flatMap((y) => occurrencesForHijriYear(y, city.country, opts.overrides));
    for (const o of occs) {
      if (o.eventId === "white-days") continue;
      const def = eventDef(o.eventId)!;
      const forms = EVENT_FORMS[o.eventId];
      const vars = { nom: forms.bs.nom, Nom: forms.bs.nom.charAt(0).toUpperCase() + forms.bs.nom.slice(1), gen: forms.bs.gen, tr: forms.tr };
      // Night events are anchored on the day after the evening (user-facing "the day of").
      const anchor = o.night ? addDays(o.start, 1) : o.start;
      if (diffDays(today, anchor) > horizon + 31 || diffDays(today, anchor) < -1) continue;
      const kind = o.night ? "night" : def.category === "season" ? "season" : def.category === "holiday" ? "holiday" : "day";
      const meta = { ref: `${o.eventId}:${o.hijriYear}`, url: `/calendar/${o.eventId}`, eventSlug: o.eventId, hijriYear: o.hijriYear };
      if (on("event") && !prefs.disabledEvents.includes(o.eventId)) {
        for (const d of prefs.eventOffsets) {
          push(`${kind}.${d}`, vars, { date: addDays(anchor, -d), minutes: EVENT_HOUR }, meta);
        }
      }
      for (const c of prefs.custom.filter((c) => c.eventId === o.eventId)) {
        const when = c.daysBefore === 0 ? MESSAGES[lang]["date.todayLabel"] : MESSAGES[lang]["date.inDays"].replace("{n}", String(c.daysBefore));
        push("custom", { ...vars, when }, { date: addDays(anchor, -c.daysBefore), minutes: c.minutes }, { ...meta, ref: `${meta.ref}:${c.id}` });
      }
    }
  }

  // ── Day-by-day categories ──────────────────────────────────────────────
  for (let i = 0; i <= horizon; i++) {
    const date = addDays(today, i);
    const tomorrow = addDays(date, 1);
    const h = toHijri(date);
    const hTomorrow = toHijri(tomorrow);
    const wd = weekdayOf(date);
    const day = prayerDay(city, date, opts.official);
    const t = day.times;
    const timesUsable = opts.official === undefined || day.source !== "calculated";
    const ramadanDay = isRamadanDay(date, city.country, opts.overrides);

    if (timesUsable && on("prayer")) {
      for (const p of prefs.prayers as PrayerKey[]) {
        const m = t[p];
        if (m == null) continue;
        const name = MESSAGES[lang][`prayer.${p}`];
        const before = prefs.prayerMinutesBefore;
        push(before > 0 ? "prayer.before" : "prayer.at", { prayer: name, min: before, time: formatMinutes(m) }, { date, minutes: m - before }, { ref: `${p}:${date}`, url: "/prayer" });
      }
    }
    if (timesUsable && ramadanDay && on("sehur") && t.fajr != null) {
      push("sehur", { min: SEHUR_MINUTES_BEFORE, time: formatMinutes(t.fajr) }, { date, minutes: t.fajr - SEHUR_MINUTES_BEFORE }, { ref: date, url: "/prayer" });
    }
    if (timesUsable && ramadanDay && on("iftar") && t.maghrib != null) {
      push("iftar", { time: formatMinutes(t.maghrib) }, { date, minutes: t.maghrib }, { ref: date, url: "/duas?c=iftar" });
    }
    if (wd === 5 && on("friday")) push("friday", {}, { date, minutes: 9 * 60 }, { ref: date, url: "/" });

    const forbiddenTomorrow =
      (hTomorrow.month === 10 && hTomorrow.day === 1) || (hTomorrow.month === 12 && hTomorrow.day >= 10 && hTomorrow.day <= 13);
    if (on("white_days") && hTomorrow.day === 13 && hTomorrow.month !== 12) {
      push("white_days", { month: HIJRI_MONTHS[lang][hTomorrow.month - 1] }, { date, minutes: 20 * 60 }, { ref: `${hTomorrow.year}-${hTomorrow.month}`, url: "/calendar/white-days" });
    }
    const tw = weekdayOf(tomorrow);
    if (on("mon_thu") && (tw === 1 || tw === 4) && !forbiddenTomorrow && hTomorrow.month !== 9) {
      push("mon_thu", { weekday: WEEKDAYS[lang][tw] }, { date, minutes: 20 * 60 }, { ref: tomorrow, url: "/calendar" });
    }
    if (on("ramadan_countdown")) {
      const ram = fromRamadan(date, city.country, opts.overrides);
      if (ram !== null && (ram === 30 || ram === 14)) push("ramadan_countdown", { n: ram }, { date, minutes: 10 * 60 }, { ref: `${h.year}:${ram}`, url: "/calendar/ramadan-start" });
    }
    if (on("daily_hadith")) {
      const pool = HADITHS.filter((x) => visibleStatus(effectiveStatus(published, reviewKey("hadith", x.id), x, x.verification.status), mode));
      const hd = itemForDate(date, pool);
      if (hd) push("daily_hadith", { text: truncate(hd.text[lang]) }, { date, minutes: 8 * 60 }, { ref: date, url: "/hadith" });
    }
    if (on("daily_dua")) {
      const pool = CORE_DUAS.filter((x) => visibleStatus(effectiveStatus(published, reviewKey("dua", x.id), x, x.verification.status), mode));
      const du = itemForDate(date, pool);
      if (du) push("daily_dua", { text: truncate(du.meaning[lang]) }, { date, minutes: 20 * 60 + 30 }, { ref: date, url: `/duas#${du.id}` });
    }
    if (on("morning_adhkar") && t.fajr != null && t.sunrise != null) {
      push("morning_adhkar", {}, { date, minutes: Math.round((t.fajr + t.sunrise) / 2) }, { ref: date, url: "/duas?c=morning" });
    }
    if (on("evening_adhkar") && t.asr != null && t.maghrib != null) {
      push("evening_adhkar", {}, { date, minutes: Math.max(t.asr, t.maghrib - 45) }, { ref: date, url: "/duas?c=evening" });
    }
  }

  return jobs.sort((a, b) => a.sendAt.getTime() - b.sendAt.getTime());
}

/** Days from `date` until 1 Ramadan (null if Ramadan is not ahead within a year). */
function fromRamadan(date: string, country: "BA" | "TR", overrides?: VerifiedDate[]): number | null {
  const hy = toHijri(date).year;
  for (const y of [hy, hy + 1]) {
    const o = occurrencesForHijriYear(y, country, overrides).find((x) => x.eventId === "ramadan-start")!;
    const d = diffDays(date, o.start);
    if (d >= 0) return d;
  }
  return null;
}

// ── Reconciliation ───────────────────────────────────────────────────────

export interface StoredJob {
  id: string;
  key: string;
  sendAt: Date;
  payload: PlannedJob["payload"];
  state: "pending" | "sending" | "sent" | "failed" | "cancelled";
}

export interface Reconciliation {
  insert: PlannedJob[];
  update: { id: string; job: PlannedJob }[];
  cancel: string[];
}

/**
 * Diff a fresh plan against stored jobs for one device.
 * - new keys → insert; pending jobs whose time/text changed → update
 * - pending jobs no longer planned (and still in the future) → cancel
 * - already sent/failed keys are never re-inserted (duplicate prevention)
 */
export function reconcile(stored: StoredJob[], planned: PlannedJob[], now: Date): Reconciliation {
  const byKey = new Map(stored.map((s) => [s.key, s]));
  const plannedKeys = new Set(planned.map((p) => p.key));
  const out: Reconciliation = { insert: [], update: [], cancel: [] };
  for (const p of planned) {
    const s = byKey.get(p.key);
    if (!s) out.insert.push(p);
    else if (s.state === "pending" && (s.sendAt.getTime() !== p.sendAt.getTime() || JSON.stringify(s.payload) !== JSON.stringify(p.payload))) {
      out.update.push({ id: s.id, job: p });
    } else if (s.state === "cancelled") {
      out.update.push({ id: s.id, job: p }); // re-enabled
    }
  }
  for (const s of stored) {
    if (s.state === "pending" && !plannedKeys.has(s.key) && s.sendAt > now) out.cancel.push(s.id);
  }
  return out;
}

// ── Delivery policy ──────────────────────────────────────────────────────

export type DeliveryOutcome = "sent" | "expired" | "retry" | "failed";

/** Classify a push service response (RFC 8030). */
export function classifyPushResponse(status: number | null): DeliveryOutcome {
  if (status === null) return "retry"; // network error
  if (status >= 200 && status < 300) return "sent";
  if (status === 404 || status === 410) return "expired";
  if (status === 429 || status >= 500) return "retry";
  return "failed";
}

export const RETRY_DELAYS_MIN = [1, 5, 30] as const;
export const MAX_ATTEMPTS = RETRY_DELAYS_MIN.length + 1;

/** When to retry after `attempts` failed tries, or null to give up. */
export function nextRetryAt(attempts: number, now: Date): Date | null {
  const delay = RETRY_DELAYS_MIN[attempts - 1];
  return delay === undefined ? null : new Date(now.getTime() + delay * 60000);
}

/** A notification sent too late is worse than none. */
export function isStale(category: NotificationCategory, sendAt: Date, now: Date): boolean {
  const lateMin = (now.getTime() - sendAt.getTime()) / 60000;
  const limit = category === "prayer" || category === "sehur" || category === "iftar" ? 15 : 6 * 60;
  return lateMin > limit;
}
