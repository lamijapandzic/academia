"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/prefs";
import { Card, SectionTitle, Skeleton } from "../ui";
import { adminFetch, type ContentStatus } from "./api";
import { errorText } from "./admin-app";

interface Dash {
  content: { kind: string; status: ContentStatus; n: number }[];
  jobs24h: { state: string; n: number }[];
  devices: number;
  subs: number;
}

const STATUSES: ContentStatus[] = ["awaiting_verification", "verified", "draft", "published", "archived"];
const KINDS = ["hadith", "dua", "event", "template"] as const;

export function DashboardTab({ onGo }: { onGo: (tab: "content") => void }) {
  const { t } = useT();
  const [d, setD] = useState<Dash | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    adminFetch<Dash>("dashboard").then(setD).catch((e) => setErr(errorText(t, e)));
  }, [t]);
  if (err) return <p role="alert" className="text-danger">{err}</p>;
  if (!d) return <Skeleton className="h-64 w-full" />;
  const count = (kind: string, status: string) => d.content.find((c) => c.kind === kind && c.status === status)?.n ?? 0;
  const pending = d.content.filter((c) => c.status === "awaiting_verification").reduce((a, c) => a + c.n, 0);
  const total = d.content.reduce((a, c) => a + c.n, 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button type="button" onClick={() => onGo("content")} className="rounded-2xl border border-gold/40 bg-gold/10 p-4 text-left shadow-soft hover:bg-gold/15">
          <p className="text-[12px] text-muted">{t("adm.pendingReview")}</p>
          <p className="mt-1 text-[28px] font-light tabular">{pending}</p>
        </button>
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-soft">
          <p className="text-[12px] text-muted">{t("adm.registryTotal")}</p>
          <p className="mt-1 text-[28px] font-light tabular">{total}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-soft">
          <p className="text-[12px] text-muted">{t("adm.devices")}</p>
          <p className="mt-1 text-[28px] font-light tabular">{d.devices}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-soft">
          <p className="text-[12px] text-muted">{t("adm.subscriptions")}</p>
          <p className="mt-1 text-[28px] font-light tabular">{d.subs}</p>
        </div>
      </div>

      {total === 0 ? <p className="rounded-2xl border border-border bg-surface-2 p-4 text-[14px] text-muted">{t("adm.emptyRegistry")}</p> : null}

      <section aria-labelledby="dash-content">
        <SectionTitle id="dash-content">{t("adm.contentByStatus")}</SectionTitle>
        <Card className="overflow-x-auto">
          <table className="w-full text-[14px]">
            <thead>
              <tr className="border-b border-border text-left text-[12px] text-muted">
                <th scope="col" className="px-4 py-2.5 font-medium">{t("adm.kind")}</th>
                {STATUSES.map((s) => (
                  <th key={s} scope="col" className="px-3 py-2.5 text-right font-medium">{t(`status.${s}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {KINDS.map((k) => (
                <tr key={k} className="border-b border-border last:border-0">
                  <th scope="row" className="px-4 py-2.5 text-left font-medium">{t(`adm.kind.${k}`)}</th>
                  {STATUSES.map((s) => (
                    <td key={s} className="px-3 py-2.5 text-right tabular">{count(k, s)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section aria-labelledby="dash-jobs">
        <SectionTitle id="dash-jobs">{t("adm.jobs24h")}</SectionTitle>
        <Card className="flex flex-wrap gap-6 p-5">
          {["pending", "sending", "sent", "failed", "cancelled"].map((s) => (
            <div key={s}>
              <p className="text-[12px] text-muted">{t(`adm.job.${s}` as "adm.job.sent")}</p>
              <p className="text-[22px] font-light tabular">{d.jobs24h.find((j) => j.state === s)?.n ?? 0}</p>
            </div>
          ))}
        </Card>
      </section>
    </div>
  );
}
