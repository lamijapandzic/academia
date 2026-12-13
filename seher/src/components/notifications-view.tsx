"use client";

import { ArrowLeft, BellOff, BellRing, Info, Send, Smartphone } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { CONTENT_MODE } from "@/content/mode";
import { EVENT_OFFSETS, NOTIFICATION_CATEGORIES, type NotificationCategory, type NotificationPrefs } from "@/lib/domain/notification-prefs";
import { PRAYER_KEYS } from "@/lib/domain/prayer-calc";
import { formatMinutes, wallClock } from "@/lib/domain/time";
import { formatGregorian } from "@/lib/i18n/format";
import { useCity } from "@/lib/use-day";
import type { MessageKey } from "@/lib/i18n/messages";
import { useT } from "@/lib/prefs";
import { disablePush, enablePush, fetchPushStatus, PushError, sendTestPush, type StatusJob } from "@/lib/push-client";
import { Button, Card, SectionTitle, Skeleton, cx } from "./ui";
import { usePush, type SaveState } from "./use-push";

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-12 w-full items-center justify-between gap-4 px-5 py-2 text-left text-[15px] transition-colors hover:bg-surface-2 disabled:opacity-50 disabled:hover:bg-transparent"
    >
      <span>{label}</span>
      <span
        aria-hidden
        className={cx(
          "relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200",
          checked ? "bg-primary dark:bg-gold" : "bg-border",
        )}
      >
        <span
          className={cx(
            "absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow-soft transition-transform duration-200 motion-reduce:transition-none",
            checked ? "translate-x-[18px]" : "translate-x-0.5",
          )}
        />
      </span>
    </button>
  );
}

function Chip({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "min-h-10 rounded-full border px-4 text-[13px] font-medium transition-colors duration-200 disabled:opacity-50",
        checked ? "border-primary bg-primary text-primary-ink dark:border-gold dark:bg-gold dark:text-bg" : "border-border bg-surface text-ink hover:bg-surface-2",
      )}
    >
      {children}
    </button>
  );
}

export function SaveIndicator({ state }: { state: SaveState }) {
  const { t } = useT();
  const text = state === "saving" ? t("notif.saving") : state === "saved" ? t("notif.saved") : state === "error" ? t("notif.error") : "";
  return (
    <span role="status" className={cx("text-[12px]", state === "error" ? "text-danger" : "text-muted")}>
      {text}
    </span>
  );
}

const toTime = (m: number) => formatMinutes(m);
const fromTime = (s: string) => {
  const [h, m] = s.split(":").map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

function StatusList({ enabled }: { enabled: boolean }) {
  const { t, lang } = useT();
  const city = useCity();
  const [jobs, setJobs] = useState<StatusJob[] | null>(null);
  const load = useCallback(() => {
    fetchPushStatus().then((s) => setJobs(s?.jobs ?? []));
  }, []);
  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);
  if (!enabled || !city) return null;
  // Our own formatting in the city's zone: browsers lack Bosnian locale data and run in the device's zone.
  const fmt = (iso: string) => {
    const w = wallClock(new Date(iso), city.timeZone);
    return `${formatGregorian(lang, w.date, { weekday: true, year: false })}, ${formatMinutes(w.minutes)}`;
  };
  return (
    <section aria-labelledby="n-recent">
      <SectionTitle id="n-recent">{t("notif.recent")}</SectionTitle>
      <Card className="divide-y divide-border">
        {jobs === null ? (
          <div className="p-5">
            <Skeleton className="h-10 w-full" />
          </div>
        ) : jobs.length === 0 ? (
          <p className="p-5 text-[14px] text-muted">{t("notif.noneYet")}</p>
        ) : (
          jobs.map((j, i) => (
            <div key={i} className="flex items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <p className="text-[14px] font-medium">{j.title ?? t(`notif.cat.${j.category}` as MessageKey)}</p>
                <p className="text-[12px] text-muted tabular">{fmt(j.send_at)}</p>
              </div>
              <span className={cx("shrink-0 text-[12px] font-medium", j.state === "failed" ? "text-danger" : j.state === "sent" ? "text-primary dark:text-gold-ink" : "text-muted")}>
                {t(`notif.state.${j.state}`)}
              </span>
            </div>
          ))
        )}
      </Card>
    </section>
  );
}

export function NotificationsView() {
  const { t } = useT();
  const { prefs, enabled, support, server, save, update } = usePush();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "err" } | null>(null);
  const [refresh, setRefresh] = useState(0);

  if (!prefs || support === null || server === null) return <Skeleton className="mt-2 h-96 w-full rounded-[var(--radius-card)]" />;

  const canUse = support === "ok" && server;
  const set = (patch: Partial<NotificationPrefs>) => update({ ...prefs, ...patch });
  const setCat = (c: NotificationCategory, v: boolean) => set({ categories: { ...prefs.categories, [c]: v } });

  async function onEnable() {
    if (!prefs) return;
    setBusy(true);
    setMessage(null);
    try {
      await enablePush(prefs);
      setRefresh((n) => n + 1);
    } catch (e) {
      const code = e instanceof PushError ? e.code : "server";
      setMessage({ text: t(code === "denied" ? "notif.denied" : code === "unavailable" ? "notif.serverOff" : "notif.error"), tone: "err" });
    } finally {
      setBusy(false);
    }
  }

  async function onDisable() {
    setBusy(true);
    await disablePush();
    setBusy(false);
    setMessage(null);
  }

  async function onTest() {
    setBusy(true);
    const ok = await sendTestPush().catch(() => false);
    setBusy(false);
    setMessage(ok ? { text: t("notif.testSent"), tone: "ok" } : { text: t("notif.testFailed"), tone: "err" });
    setRefresh((n) => n + 1);
  }

  const unavailableText =
    support === "dev" ? t("notif.devOff") : support === "ios-not-installed" ? t("notif.iosInstall") : support === "unsupported" ? t("notif.unsupported") : !server ? t("notif.serverOff") : null;

  return (
    <div className="flex flex-col gap-6 animate-rise">
      <Link href="/settings" className="inline-flex min-h-10 w-fit items-center gap-1.5 rounded-full pr-3 text-[14px] text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {t("nav.settings")}
      </Link>
      <header>
        <h1 className="font-display text-[28px] font-medium leading-tight">{t("notif.title")}</h1>
        <p className="mt-1 text-[15px] leading-relaxed text-muted">{t("notif.intro")}</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            {unavailableText ? (
              <div className="flex gap-3">
                {support === "ios-not-installed" ? <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-gold-ink" aria-hidden /> : <BellOff className="mt-0.5 h-5 w-5 shrink-0 text-gold-ink" aria-hidden />}
                <p className="text-[14px] leading-relaxed">{unavailableText}</p>
              </div>
            ) : enabled ? (
              <div className="flex flex-col gap-4">
                <p className="flex items-center gap-2 text-[15px] font-medium">
                  <BellRing className="h-5 w-5 text-primary dark:text-gold-ink" aria-hidden />
                  {t("notif.enabled")}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={onTest} disabled={busy}>
                    <Send className="h-4 w-4" aria-hidden />
                    {t("notif.test")}
                  </Button>
                  <Button variant="ghost" onClick={onDisable} disabled={busy}>
                    {t("notif.disable")}
                  </Button>
                </div>
              </div>
            ) : (
              <Button onClick={onEnable} disabled={busy} className="w-full sm:w-auto">
                <BellRing className="h-4 w-4" aria-hidden />
                {t("notif.enable")}
              </Button>
            )}
            {message ? (
              <p role="status" className={cx("mt-3 text-[13px] leading-relaxed", message.tone === "err" ? "text-danger" : "text-muted")}>
                {message.text}
              </p>
            ) : null}
            {canUse && /iphone|ipad|ipod/i.test(navigator.userAgent) ? <p className="mt-3 text-[12px] leading-relaxed text-muted">{t("notif.iosInstall")}</p> : null}
          </Card>

          <section aria-labelledby="n-cats">
            <div className="flex items-baseline justify-between">
              <SectionTitle id="n-cats">{t("notif.categories")}</SectionTitle>
              <SaveIndicator state={save} />
            </div>
            <Card className="divide-y divide-border overflow-hidden">
              {NOTIFICATION_CATEGORIES.map((c) => (
                <Switch key={c} checked={prefs.categories[c]} onChange={(v) => setCat(c, v)} label={t(`notif.cat.${c}`)} disabled={!canUse} />
              ))}
            </Card>
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="n-off">
            <SectionTitle id="n-off">{t("notif.offsets")}</SectionTitle>
            <Card className="flex flex-wrap gap-2 p-5">
              {EVENT_OFFSETS.map((o) => (
                <Chip
                  key={o}
                  disabled={!canUse || !prefs.categories.event}
                  checked={prefs.eventOffsets.includes(o)}
                  onChange={(v) => set({ eventOffsets: v ? [...prefs.eventOffsets, o].sort((a, b) => b - a) : prefs.eventOffsets.filter((x) => x !== o) })}
                >
                  {t(`notif.offset.${o}`)}
                </Chip>
              ))}
            </Card>
          </section>

          <section aria-labelledby="n-pr">
            <SectionTitle id="n-pr">{t("notif.prayers")}</SectionTitle>
            <Card className="flex flex-col gap-4 p-5">
              <div className="flex flex-wrap gap-2">
                {PRAYER_KEYS.filter((p) => p !== "sunrise").map((p) => (
                  <Chip
                    key={p}
                    disabled={!canUse || !prefs.categories.prayer}
                    checked={prefs.prayers.includes(p)}
                    onChange={(v) => set({ prayers: v ? [...prefs.prayers, p] : prefs.prayers.filter((x) => x !== p) })}
                  >
                    {t(`prayer.${p}`)}
                  </Chip>
                ))}
              </div>
              <label className="flex items-center justify-between gap-3 text-[14px]">
                {t("notif.minutesBefore")}
                <select
                  disabled={!canUse || !prefs.categories.prayer}
                  value={prefs.prayerMinutesBefore}
                  onChange={(e) => set({ prayerMinutesBefore: Number(e.target.value) })}
                  className="h-10 rounded-full border border-border bg-surface px-3 text-[14px] disabled:opacity-50"
                >
                  {[0, 5, 10, 15, 20, 30, 45, 60].map((m) => (
                    <option key={m} value={m}>
                      {m === 0 ? t("notif.atTime") : t("notif.minutes", { n: m })}
                    </option>
                  ))}
                </select>
              </label>
            </Card>
          </section>

          <section aria-labelledby="n-quiet">
            <SectionTitle id="n-quiet">{t("notif.quiet")}</SectionTitle>
            <Card className="overflow-hidden">
              <Switch
                checked={prefs.quietHours !== null}
                disabled={!canUse}
                onChange={(v) => set({ quietHours: v ? { start: 22 * 60, end: 7 * 60 } : null })}
                label={t("notif.quietOn")}
              />
              {prefs.quietHours ? (
                <div className="flex gap-3 border-t border-border px-5 py-4">
                  {(["start", "end"] as const).map((k) => (
                    <label key={k} className="flex flex-1 flex-col gap-1 text-[12px] text-muted">
                      {t(k === "start" ? "notif.from" : "notif.to")}
                      <input
                        type="time"
                        disabled={!canUse}
                        value={toTime(prefs.quietHours![k])}
                        onChange={(e) => {
                          const m = fromTime(e.target.value);
                          if (m !== null && prefs.quietHours) set({ quietHours: { ...prefs.quietHours, [k]: m } });
                        }}
                        className="h-10 rounded-xl border border-border bg-surface px-3 text-[15px] text-ink tabular"
                      />
                    </label>
                  ))}
                </div>
              ) : null}
              <p className="border-t border-border px-5 py-4 text-[13px] leading-relaxed text-muted">{t("notif.quietBody")}</p>
            </Card>
          </section>

          <StatusList key={refresh} enabled={enabled && canUse} />

          <Card className="flex gap-3 p-5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-gold-ink" aria-hidden />
            <div className="text-[13px] leading-relaxed text-muted">
              <p className="font-semibold text-ink">{t("notif.limits")}</p>
              <p className="mt-1">{t("notif.limitsBody")}</p>
              {CONTENT_MODE === "preview" ? <p className="mt-2">{t("notif.contentNote")}</p> : null}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
