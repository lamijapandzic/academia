"use client";

import { Bell, Plus, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { EventId } from "@/lib/domain/events";
import { formatMinutes } from "@/lib/domain/time";
import type { MessageKey } from "@/lib/i18n/messages";
import { useT } from "@/lib/prefs";
import { SaveIndicator, Switch } from "./notifications-view";
import { Card, SectionTitle, Skeleton } from "./ui";
import { usePush } from "./use-push";

export function EventReminders({ eventId }: { eventId: EventId }) {
  const { t } = useT();
  const { prefs, enabled, support, server, save, update } = usePush();
  const [days, setDays] = useState(2);
  const [time, setTime] = useState("19:00");

  if (!prefs || support === null || server === null) return <Skeleton className="h-32 w-full rounded-[var(--radius-card)]" />;
  const canUse = support === "ok" && server;
  const on = prefs.categories.event && !prefs.disabledEvents.includes(eventId);
  const custom = prefs.custom.filter((c) => c.eventId === eventId);

  return (
    <section aria-labelledby="rem">
      <div className="flex items-baseline justify-between">
        <SectionTitle id="rem">{t("notif.thisEvent")}</SectionTitle>
        <SaveIndicator state={save} />
      </div>
      <Card className="overflow-hidden">
        {!canUse || !enabled ? (
          <div className="flex gap-3 p-5">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-gold-ink" aria-hidden />
            <div className="text-[14px] leading-relaxed">
              <p className="text-muted">{canUse ? t("notif.offNotice") : support === "dev" ? t("notif.devOff") : !server ? t("notif.serverOff") : support === "ios-not-installed" ? t("notif.iosInstall") : t("notif.unsupported")}</p>
              {canUse ? (
                <Link href="/settings/notifications" className="mt-2 inline-flex min-h-10 items-center font-medium text-primary underline-offset-4 hover:underline dark:text-gold-ink">
                  {t("notif.manage")}
                </Link>
              ) : null}
            </div>
          </div>
        ) : (
          <>
            <Switch
              checked={on}
              label={t("notif.eventOn")}
              onChange={(v) => {
                const disabledEvents = v ? prefs.disabledEvents.filter((e) => e !== eventId) : [...prefs.disabledEvents, eventId];
                update({ ...prefs, disabledEvents, categories: v ? { ...prefs.categories, event: true } : prefs.categories });
              }}
            />
            {on && prefs.eventOffsets.length ? (
              <p className="border-t border-border px-5 py-3 text-[13px] leading-relaxed text-muted">
                {t("notif.eventOffsetsSummary", { list: prefs.eventOffsets.map((o) => t(`notif.offset.${o}` as MessageKey).toLowerCase()).join(", ") })}
              </p>
            ) : null}

            <div className="border-t border-border px-5 py-4">
              <p className="text-[14px] font-medium">{t("notif.custom")}</p>
              {custom.length ? (
                <ul className="mt-2 flex flex-col gap-1">
                  {custom.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 text-[14px]">
                      <span className="tabular">
                        {c.daysBefore === 0
                          ? t("notif.customItemDay", { time: formatMinutes(c.minutes) })
                          : t("notif.customItem", { n: c.daysBefore, time: formatMinutes(c.minutes) })}
                      </span>
                      <button
                        type="button"
                        onClick={() => update({ ...prefs, custom: prefs.custom.filter((x) => x.id !== c.id) })}
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
                        aria-label={`${t("notif.remove")}: ${c.daysBefore === 0 ? t("notif.customItemDay", { time: formatMinutes(c.minutes) }) : t("notif.customItem", { n: c.daysBefore, time: formatMinutes(c.minutes) })}`}
                      >
                        <X className="h-4 w-4" aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {prefs.custom.length < 20 ? (
                <form
                  className="mt-3 flex flex-wrap items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const [h, m] = time.split(":").map(Number);
                    if (!Number.isFinite(h) || !Number.isFinite(m)) return;
                    const id = `c-${Date.now().toString(36)}`;
                    update({ ...prefs, custom: [...prefs.custom, { id, eventId, daysBefore: days, minutes: h * 60 + m }] });
                  }}
                >
                  <label className="flex flex-col gap-1 text-[12px] text-muted">
                    {t("notif.customDays")}
                    <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-10 rounded-xl border border-border bg-surface px-3 text-[14px] text-ink">
                      {[0, 1, 2, 3, 5, 7, 10, 14, 21, 30].map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 text-[12px] text-muted">
                    {t("notif.customTime")}
                    <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="h-10 rounded-xl border border-border bg-surface px-3 text-[14px] text-ink tabular" />
                  </label>
                  <button type="submit" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-border px-4 text-[13px] font-medium hover:bg-surface-2">
                    <Plus className="h-4 w-4" aria-hidden />
                    {t("notif.customAdd")}
                  </button>
                </form>
              ) : null}
            </div>
          </>
        )}
      </Card>
    </section>
  );
}
