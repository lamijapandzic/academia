"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { EVENT_CONTENT } from "@/content/events";
import { EVENTS, occurrencesForHijriYear, type EventId } from "@/lib/domain/events";
import { toHijri } from "@/lib/domain/hijri";
import { addDays, wallClock } from "@/lib/domain/time";
import { formatGregorian } from "@/lib/i18n/format";
import { useT } from "@/lib/prefs";
import { Badge, Button, Card, SectionTitle, Skeleton, cx } from "../ui";
import { adminFetch, can, type Me } from "./api";
import { errorText, inputCls, labelCls } from "./admin-app";

interface DateRow {
  eventId: EventId;
  country: "BA" | "TR";
  hijriYear: number;
  date: string;
  status: "announced" | "confirmed";
  authorityRef: string;
  verifiedAt: string;
  verifiedBy: string | null;
}

const EVENT_IDS = EVENTS.filter((e) => e.id !== "white-days").map((e) => e.id);

export function DatesTab({ me }: { me: Me }) {
  const { t, lang } = useT();
  const today = wallClock(new Date(), "Europe/Sarajevo").date;
  const [rows, setRows] = useState<DateRow[] | null>(null);
  const [eventId, setEventId] = useState<EventId>("ramadan-start");
  const [country, setCountry] = useState<"BA" | "TR">("BA");
  const [hijriYear, setHijriYear] = useState(toHijri(today).year);
  const [status, setStatus] = useState<"announced" | "confirmed">("announced");
  const [authorityRef, setAuthorityRef] = useState("");
  const estimate = useMemo(() => occurrencesForHijriYear(hijriYear, country, []).find((o) => o.eventId === eventId)?.start ?? today, [hijriYear, country, eventId, today]);
  const [date, setDate] = useState(estimate);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => setDate(estimate), [estimate]);

  const load = useCallback(() => {
    adminFetch<{ dates: DateRow[] }>("dates")
      .then((r) => setRows(r.dates))
      .catch((e) => setMsg({ text: errorText(t, e), ok: false }));
  }, [t]);
  useEffect(load, [load]);

  const canEdit = can(me, "reviewer");

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      await adminFetch("dates", { method: "POST", body: { eventId, country, hijriYear, date, status, authorityRef } });
      setMsg({ text: t("adm.dateSaved"), ok: true });
      setAuthorityRef("");
      load();
    } catch (x) {
      setMsg({ text: errorText(t, x), ok: false });
    }
  }

  async function revert(r: DateRow) {
    if (!confirm(t("adm.revertConfirm"))) return;
    try {
      await adminFetch("dates-revert", { method: "POST", body: { eventId: r.eventId, country: r.country, hijriYear: r.hijriYear } });
      load();
    } catch (x) {
      setMsg({ text: errorText(t, x), ok: false });
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <section aria-labelledby="d-new">
        <SectionTitle id="d-new">{t("adm.recordDate")}</SectionTitle>
        <Card className="p-5">
          {canEdit ? (
            <form onSubmit={submit} className="flex flex-col gap-3">
              <label className={labelCls}>
                {t("adm.event")}
                <select value={eventId} onChange={(e) => setEventId(e.target.value as EventId)} className={inputCls}>
                  {EVENT_IDS.map((id) => (
                    <option key={id} value={id}>
                      {EVENT_CONTENT[id].name[lang]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className={labelCls}>
                  {t("adm.country")}
                  <select value={country} onChange={(e) => setCountry(e.target.value as "BA" | "TR")} className={inputCls}>
                    <option value="BA">{t("adm.country.BA")}</option>
                    <option value="TR">{t("adm.country.TR")}</option>
                  </select>
                </label>
                <label className={labelCls}>
                  {t("adm.hijriYear")}
                  <input type="number" min={1440} max={1500} value={hijriYear} onChange={(e) => setHijriYear(Number(e.target.value))} className={cx(inputCls, "tabular")} />
                </label>
              </div>
              <label className={labelCls}>
                {EVENTS.find((e) => e.id === eventId)?.night ? t("adm.dateEvening") : t("adm.date")}
                <input type="date" required value={date} min={addDays(estimate, -3)} max={addDays(estimate, 3)} onChange={(e) => setDate(e.target.value)} className={cx(inputCls, "tabular")} />
              </label>
              <p className="-mt-1 text-[12px] text-muted">{t("adm.estimateWas", { date: formatGregorian(lang, estimate, { weekday: true }) })}</p>
              <label className={labelCls}>
                {t("adm.dateStatus")}
                <select value={status} onChange={(e) => setStatus(e.target.value as "announced" | "confirmed")} className={inputCls}>
                  <option value="announced">{t("status.announced")}</option>
                  <option value="confirmed">{t("status.confirmed")}</option>
                </select>
              </label>
              <label className={labelCls}>
                {t("adm.authorityRef")}
                <input required minLength={5} maxLength={300} value={authorityRef} onChange={(e) => setAuthorityRef(e.target.value)} placeholder={t("adm.authorityPlaceholder")} className={inputCls} />
              </label>
              <Button type="submit">{t("adm.save")}</Button>
            </form>
          ) : (
            <p className="text-[14px] text-muted">{t("adm.reviewerOnly")}</p>
          )}
          {msg ? (
            <p role={msg.ok ? "status" : "alert"} className={cx("mt-3 text-[13px]", msg.ok ? "text-muted" : "text-danger")}>
              {msg.text}
            </p>
          ) : null}
        </Card>
      </section>

      <section aria-labelledby="d-list">
        <SectionTitle id="d-list">{t("adm.officialDates")}</SectionTitle>
        <Card className="divide-y divide-border">
          {rows === null ? (
            <div className="p-4">
              <Skeleton className="h-32 w-full" />
            </div>
          ) : rows.length === 0 ? (
            <p className="p-5 text-[14px] text-muted">{t("adm.noDates")}</p>
          ) : (
            rows.map((r) => (
              <div key={`${r.eventId}-${r.country}-${r.hijriYear}`} className="flex items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="text-[14px] font-medium">
                    {EVENT_CONTENT[r.eventId]?.name[lang] ?? r.eventId} · {r.country} · {r.hijriYear}
                  </p>
                  <p className="text-[13px] tabular">{formatGregorian(lang, r.date, { weekday: true })}</p>
                  <p className="mt-1 text-[12px] text-muted">
                    {r.authorityRef} · {r.verifiedBy ?? "—"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Badge tone="primary">{t(`status.${r.status}`)}</Badge>
                  {canEdit ? (
                    <button type="button" onClick={() => revert(r)} className="min-h-9 rounded-full px-3 text-[12px] font-medium text-danger hover:bg-surface-2">
                      {t("adm.revert")}
                    </button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </Card>
      </section>
    </div>
  );
}
