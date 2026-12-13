"use client";

import { Check, ChevronLeft, ChevronRight, Download, Minus, Plus, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ramadanInfo, ramadanSpan } from "@/lib/domain/ramadan";
import { addDays, diffDays, weekdayOf } from "@/lib/domain/time";
import {
  EMPTY_TRACKER,
  FAST_KINDS,
  TRACKED_PRAYERS,
  emptyDay,
  fastsBetween,
  lastDays,
  prayerStreak,
  prayersDone,
  qadaRemaining,
  sanitizeTracker,
  setDay,
  summary,
  type TrackerData,
} from "@/lib/domain/tracker";
import { formatGregorian } from "@/lib/i18n/format";
import { HIJRI_MONTHS, WEEKDAYS_SHORT } from "@/lib/i18n/messages";
import { useOverrides } from "@/lib/content-status";
import { useT } from "@/lib/prefs";
import { useDay } from "@/lib/use-day";
import { Button, Card, SectionTitle, Segmented, Skeleton, cx } from "./ui";

const KEY = "seher.tracker.v1";
const listeners = new Set<() => void>();
let cached: TrackerData | null = null;

function read(): TrackerData {
  if (cached) return cached;
  try {
    cached = sanitizeTracker(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    cached = EMPTY_TRACKER;
  }
  return cached;
}

function write(next: TrackerData) {
  cached = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode: memory only */
  }
  listeners.forEach((l) => l());
}

function useTracker(): TrackerData | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => null,
  );
}

function tasbihToday(today: string): number {
  try {
    const s = JSON.parse(localStorage.getItem("seher.tasbih.v1") ?? "null") as { day?: string; dayTotal?: number } | null;
    return s?.day === today && typeof s.dayTotal === "number" ? s.dayTotal : 0;
  } catch {
    return 0;
  }
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4 shadow-soft">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="mt-1 text-[24px] font-light leading-tight tabular">{value}</p>
      {sub ? <p className="mt-0.5 text-[12px] text-muted">{sub}</p> : null}
    </div>
  );
}

export function TrackerView() {
  const { t, lang } = useT();
  const day = useDay();
  const data = useTracker();
  const overrides = useOverrides();
  const [offset, setOffset] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [dhikr, setDhikr] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const today = day?.wall.date ?? null;

  useEffect(() => {
    if (today) setDhikr(tasbihToday(today));
  }, [today]);

  const ramadan = useMemo(() => {
    if (!today || !day) return null;
    const info = ramadanInfo(today, day.city.country, overrides);
    // Current Ramadan, or the last one if we are before the next.
    const span = info.phase === "during" ? info.span : ramadanSpan(info.span.hijriYear - 1, day.city.country, overrides);
    return { span, during: info.phase === "during" };
  }, [today, day, overrides]);

  if (!data || !today || !day || !ramadan) return <Skeleton className="mt-2 h-96 w-full rounded-[var(--radius-card)]" />;

  const date = addDays(today, -offset);
  const log = data.days[date] ?? emptyDay();
  const week = summary(data, today, 7);
  const streak = prayerStreak(data, today);
  const update = (patch: Partial<typeof log>) => write(setDay(data, date, { ...log, ...patch }));
  const ramadanFasts = fastsBetween(data, ramadan.span.start, ramadan.span.end, "ramadan");

  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `seher-ibadet-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function importData(file: File) {
    try {
      const next = sanitizeTracker(JSON.parse(await file.text()));
      if (!confirm(t("trk.importConfirm", { n: Object.keys(next.days).length }))) return;
      write(next);
      setMessage(t("trk.imported"));
    } catch {
      setMessage(t("trk.importFailed"));
    }
  }

  return (
    <div className="flex flex-col gap-6 animate-rise">
      <header className="pt-2">
        <h1 className="font-display text-[28px] font-medium leading-tight">{t("trk.title")}</h1>
        <p className="mt-1 text-[14px] leading-relaxed text-muted">{t("trk.intro")}</p>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("trk.streak")} value={t("trk.daysN", { n: streak })} />
        <Stat label={t("trk.week")} value={`${week.prayers}/${week.prayersPossible}`} sub={t("trk.prayersLabel")} />
        <Stat label={t("trk.ramadanFasts")} value={`${ramadanFasts}/${ramadan.span.days}`} sub={`${HIJRI_MONTHS[lang][8]} ${ramadan.span.hijriYear}.`} />
        <Stat label={t("trk.qada")} value={String(qadaRemaining(data))} sub={t("trk.qadaSub")} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section aria-labelledby="trk-day">
          <div className="mb-3 flex items-center justify-between gap-2 px-1">
            <button type="button" onClick={() => setOffset((o) => o + 1)} className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2" aria-label={t("trk.prevDay")}>
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
            <h2 id="trk-day" className="text-center text-[15px] font-medium" aria-live="polite">
              {offset === 0 ? t("trk.today") : formatGregorian(lang, date, { weekday: true, year: false })}
            </h2>
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => setOffset((o) => Math.max(0, o - 1))}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2 disabled:opacity-30"
              aria-label={t("trk.nextDay")}
            >
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <Card className="flex flex-col gap-5 p-5">
            <div>
              <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{t("trk.prayers")}</p>
              <div className="mt-3 grid grid-cols-5 gap-2">
                {TRACKED_PRAYERS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={log.prayers[p]}
                    onClick={() => update({ prayers: { ...log.prayers, [p]: !log.prayers[p] } })}
                    className={cx(
                      "flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border text-[12px] font-medium transition-colors duration-200",
                      log.prayers[p] ? "border-primary bg-primary text-primary-ink dark:border-gold dark:bg-gold dark:text-bg" : "border-border hover:bg-surface-2",
                    )}
                  >
                    <span className={cx("flex h-6 w-6 items-center justify-center rounded-full border", log.prayers[p] ? "border-transparent bg-white/20" : "border-border")} aria-hidden>
                      {log.prayers[p] ? <Check className="h-4 w-4" /> : null}
                    </span>
                    {t(`prayer.${p}`)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{t("trk.fast")}</p>
              <div className="overflow-x-auto">
                <Segmented
                  label={t("trk.fast")}
                  value={log.fast}
                  onChange={(fast) => update({ fast })}
                  options={FAST_KINDS.map((k) => ({ value: k, label: t(`trk.fast.${k}`) }))}
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <p className="text-[15px]">{t("trk.quran")}</p>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => update({ quranPages: Math.max(0, log.quranPages - 1) })} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border hover:bg-surface-2" aria-label={t("trk.less")}>
                  <Minus className="h-4 w-4" aria-hidden />
                </button>
                <span className="w-12 text-center text-[20px] tabular" aria-live="polite">
                  {log.quranPages}
                </span>
                <button type="button" onClick={() => update({ quranPages: Math.min(604, log.quranPages + 1) })} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border hover:bg-surface-2" aria-label={t("trk.more")}>
                  <Plus className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
            {offset === 0 ? <p className="text-[13px] text-muted tabular">{t("tasbih.total", { n: dhikr })}</p> : null}
          </Card>
        </section>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="trk-last">
            <SectionTitle id="trk-last">{t("trk.last7")}</SectionTitle>
            <Card className="grid grid-cols-7 gap-1 p-4">
              {lastDays(today, 7).map((d) => {
                const n = prayersDone(data.days[d]);
                const fasted = (data.days[d]?.fast ?? "none") !== "none";
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setOffset(diffDays(d, today))}
                    aria-pressed={d === date}
                    className={cx("flex flex-col items-center gap-1.5 rounded-xl py-2 hover:bg-surface-2", d === date && "bg-surface-2")}
                  >
                    <span className="sr-only">{`${formatGregorian(lang, d, { weekday: true, year: false })}: ${t("trk.prayersOf", { n })}${fasted ? `, ${t("trk.fasted")}` : ""}`}</span>
                    <span className="text-[11px] text-muted" aria-hidden>{WEEKDAYS_SHORT[lang][weekdayOf(d)]}</span>
                    <span className="relative flex h-9 w-9 items-center justify-center rounded-full text-[12px] font-medium tabular" style={{ background: `conic-gradient(var(--primary) ${n * 72}deg, var(--border) 0)` }} aria-hidden>
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface">{n}</span>
                    </span>
                    <span className={cx("h-1.5 w-1.5 rounded-full", fasted ? "bg-gold" : "bg-transparent")} aria-hidden />
                  </button>
                );
              })}
            </Card>
            <p className="mt-2 px-1 text-[12px] text-muted">{t("trk.legend")}</p>
          </section>

          <section aria-labelledby="trk-qada">
            <SectionTitle id="trk-qada">{t("trk.qadaTitle")}</SectionTitle>
            <Card className="p-5">
              <label className="flex items-center justify-between gap-3 text-[15px]">
                {t("trk.qadaOwed")}
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={10000}
                  value={data.qadaOwed}
                  onChange={(e) => {
                    const n = Math.floor(Number(e.target.value));
                    if (Number.isFinite(n) && n >= 0 && n <= 10000) write({ ...data, qadaOwed: n });
                  }}
                  className="h-10 w-24 rounded-xl border border-border bg-surface px-3 text-right text-[15px] tabular"
                />
              </label>
              <p className="mt-2 text-[13px] leading-relaxed text-muted">{t("trk.qadaHelp")}</p>
            </Card>
          </section>

          <section aria-labelledby="trk-data">
            <SectionTitle id="trk-data">{t("trk.data")}</SectionTitle>
            <Card className="p-5">
              <p className="text-[13px] leading-relaxed text-muted">{t("trk.private")}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="outline" onClick={exportData}>
                  <Download className="h-4 w-4" aria-hidden />
                  {t("trk.export")}
                </Button>
                <Button variant="outline" onClick={() => fileRef.current?.click()}>
                  <Upload className="h-4 w-4" aria-hidden />
                  {t("trk.import")}
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  aria-label={t("trk.import")}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) importData(f);
                    e.target.value = "";
                  }}
                />
                <Button
                  variant="ghost"
                  className="text-danger"
                  onClick={() => {
                    if (confirm(t("trk.deleteConfirm"))) {
                      write({ ...EMPTY_TRACKER, days: {} });
                      setMessage(t("trk.deleted"));
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                  {t("trk.delete")}
                </Button>
              </div>
              {message ? (
                <p role="status" className="mt-3 text-[13px] text-muted">
                  {message}
                </p>
              ) : null}
            </Card>
          </section>
        </div>
      </div>
    </div>
  );
}
