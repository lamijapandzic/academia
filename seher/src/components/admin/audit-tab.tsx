"use client";

import { useEffect, useState } from "react";
import { formatTimestamp } from "@/lib/i18n/format";
import type { MessageKey } from "@/lib/i18n/messages";
import { useT } from "@/lib/prefs";
import { Button, Card, Skeleton } from "../ui";
import { adminFetch } from "./api";
import { errorText } from "./admin-app";

interface Entry {
  id: number;
  table_name: string;
  row_id: string;
  action: string;
  at: string;
  actor: string | null;
  from_status: string | null;
  to_status: string | null;
}

export function AuditTab() {
  const { t, lang } = useT();
  const [rows, setRows] = useState<Entry[] | null>(null);
  const [more, setMore] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  async function load(before?: number) {
    try {
      const r = await adminFetch<{ entries: Entry[] }>("audit", { query: { before: before ? String(before) : undefined } });
      setRows((prev) => (before && prev ? [...prev, ...r.entries] : r.entries));
      setMore(r.entries.length === 50);
    } catch (e) {
      setErr(errorText(t, e));
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (err) return <p role="alert" className="text-danger">{err}</p>;
  if (!rows) return <Skeleton className="h-64 w-full" />;
  const status = (s: string | null) => (s ? t(`status.${s}` as MessageKey) : "");

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] text-muted">{t("adm.auditHelp")}</p>
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-[13px]">
          <thead>
            <tr className="border-b border-border text-left text-[12px] text-muted">
              <th scope="col" className="px-4 py-2.5 font-medium">{t("adm.when")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("adm.who")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("adm.what")}</th>
              <th scope="col" className="px-4 py-2.5 font-medium">{t("adm.change")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                <td className="whitespace-nowrap px-4 py-2 text-muted tabular">{formatTimestamp(lang, r.at, { seconds: true })}</td>
                <td className="px-3 py-2">{r.actor ?? t("adm.system")}</td>
                <td className="px-3 py-2">
                  <span className="font-mono text-[12px]">{r.table_name}</span> <span className="font-mono text-[12px] text-muted">{r.row_id}</span>
                </td>
                <td className="px-4 py-2">
                  {r.from_status && r.to_status && r.from_status !== r.to_status ? `${status(r.from_status)} → ${status(r.to_status)}` : t(`adm.op.${r.action}` as MessageKey)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {more ? (
        <Button variant="outline" className="self-start" onClick={() => load(rows[rows.length - 1]?.id)}>
          {t("adm.loadMore")}
        </Button>
      ) : null}
    </div>
  );
}
