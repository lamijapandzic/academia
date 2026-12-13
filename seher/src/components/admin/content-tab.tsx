"use client";

import { AlertTriangle, RefreshCw, Search, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Lang } from "@/content/types";
import { formatTimestamp } from "@/lib/i18n/format";
import type { MessageKey } from "@/lib/i18n/messages";
import { useT } from "@/lib/prefs";
import { Badge, Button, Card, Skeleton, cx } from "../ui";
import { adminFetch, can, type ContentStatus, type Me } from "./api";
import { errorText, inputCls, labelCls } from "./admin-app";

interface Row {
  key: string;
  kind: string;
  title: string;
  status: ContentStatus;
  reference: string;
  last_review: { decision: string; at: string; by: string } | null;
}

interface Item {
  key: string;
  kind: string;
  title: string;
  status: ContentStatus;
  checksum: string;
  arabic: string | null;
  transliteration: string | null;
  reference: string;
  grading: string | null;
  evidence: string;
  translations: { lang: "bs" | "tr"; body: string; explanation: string | null }[];
  reviews: { decision: string; note: string | null; at: string; reviewer: string; checksum: string | null }[];
  history: { action: string; at: string; actor: string | null; from_status: string | null; to_status: string | null }[];
  inCode: boolean;
  codeChanged: boolean;
}

type Action = "approve" | "request_changes" | "publish" | "unpublish" | "archive" | "resubmit";
const ACTIONS: { id: Action; from: ContentStatus[]; role: Me["role"]; note?: boolean; primary?: boolean }[] = [
  { id: "approve", from: ["awaiting_verification"], role: "reviewer", primary: true },
  { id: "publish", from: ["verified"], role: "reviewer", primary: true },
  { id: "request_changes", from: ["awaiting_verification", "verified"], role: "reviewer", note: true },
  { id: "unpublish", from: ["published"], role: "reviewer", note: true },
  { id: "resubmit", from: ["draft", "archived"], role: "editor" },
  { id: "archive", from: ["draft", "awaiting_verification", "verified", "published"], role: "admin" },
];

const tone = (s: ContentStatus) => (s === "published" ? "primary" : s === "verified" ? "gold" : "neutral");

export function StatusPill({ status }: { status: ContentStatus }) {
  const { t } = useT();
  return <Badge tone={tone(status)}>{t(`status.${status}`)}</Badge>;
}

function fmt(at: string, lang: Lang) {
  return formatTimestamp(lang, at);
}

function Detail({ k, me, onChanged, onClose }: { k: string; me: Me; onChanged: () => void; onClose: () => void }) {
  const { t, lang } = useT();
  const [item, setItem] = useState<Item | null>(null);
  const [note, setNote] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  // On narrow screens the detail sits below the list: bring it into view and move focus to it.
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    ref.current?.focus({ preventScroll: true });
  }, []);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    adminFetch<{ item: Item }>("item", { query: { key: k } })
      .then((r) => setItem(r.item))
      .catch((e) => setMsg({ text: errorText(t, e), ok: false }));
  }, [k, t]);
  useEffect(load, [load]);

  async function act(a: (typeof ACTIONS)[number]) {
    if (a.note && !note.trim()) return setMsg({ text: t("adm.err.note_required"), ok: false });
    setBusy(true);
    try {
      await adminFetch("transition", { method: "POST", body: { key: k, action: a.id, note: note.trim() || undefined } });
      setNote("");
      setMsg({ text: t("adm.done"), ok: true });
      load();
      onChanged();
    } catch (e) {
      setMsg({ text: errorText(t, e), ok: false });
    } finally {
      setBusy(false);
    }
  }

  if (!item) return <Skeleton className="h-96 w-full" />;
  const available = ACTIONS.filter((a) => a.from.includes(item.status) && can(me, a.role));

  return (
    <div ref={ref} tabIndex={-1} className="scroll-mt-32 focus:outline-none">
    <Card as="article" className="flex flex-col gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[12px] text-muted">{item.key}</p>
          <h2 className="mt-1 text-[17px] font-semibold leading-snug">{item.title}</h2>
        </div>
        <button type="button" onClick={onClose} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-surface-2" aria-label={t("adm.close")}>
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={item.status} />
        <Badge>{t(`adm.kind.${item.kind}` as MessageKey)}</Badge>
        <span className="text-[12px] text-muted">{item.reference}</span>
        {item.grading ? <Badge tone="primary">{item.grading}</Badge> : null}
      </div>
      {item.codeChanged || !item.inCode ? (
        <p className="flex gap-2 rounded-xl border border-gold/40 bg-gold/10 p-3 text-[13px]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold-ink" aria-hidden />
          {item.inCode ? t("adm.codeChanged") : t("adm.notInCode")}
        </p>
      ) : null}

      {item.arabic ? (
        <p className="arabic text-[22px] leading-[2]" lang="ar">
          {item.arabic}
        </p>
      ) : null}
      {item.transliteration ? <p className="text-[13px] italic text-muted">{item.transliteration}</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        {item.translations.map((tr) => (
          <div key={tr.lang} className="rounded-xl border border-border p-3" lang={tr.lang}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{tr.lang === "bs" ? "Bosanski" : "Türkçe"}</p>
            <p className="mt-1 whitespace-pre-line text-[14px] leading-relaxed">{tr.body}</p>
            {tr.explanation ? <p className="mt-2 text-[13px] leading-relaxed text-muted">{tr.explanation}</p> : null}
          </div>
        ))}
      </div>
      <details className="text-[12px] text-muted">
        <summary className="cursor-pointer">{t("adm.checksum")}</summary>
        <p className="mt-1 break-all font-mono">{item.checksum}</p>
      </details>

      {available.length ? (
        <div className="flex flex-col gap-3 border-t border-border pt-4">
          {available.some((a) => a.note) ? (
            <label className={labelCls}>
              {t("adm.note")}
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={3} className={cx(inputCls, "h-auto py-2")} />
            </label>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {available.map((a) => (
              <Button key={a.id} variant={a.primary ? "primary" : "outline"} disabled={busy || item.codeChanged} onClick={() => act(a)}>
                {t(`adm.action.${a.id}`)}
              </Button>
            ))}
          </div>
          <p className="text-[12px] text-muted">{t("adm.reviewRule")}</p>
        </div>
      ) : null}
      {msg ? (
        <p role={msg.ok ? "status" : "alert"} className={cx("text-[13px]", msg.ok ? "text-muted" : "text-danger")}>
          {msg.text}
        </p>
      ) : null}

      {item.reviews.length ? (
        <section className="border-t border-border pt-4">
          <h3 className="text-[13px] font-semibold">{t("adm.reviews")}</h3>
          <ul className="mt-2 flex flex-col gap-2">
            {item.reviews.map((r, i) => (
              <li key={i} className="text-[13px]">
                <span className="font-medium">{t(`adm.decision.${r.decision}` as MessageKey)}</span> · {r.reviewer} · <span className="text-muted">{fmt(r.at, lang)}</span>
                {r.checksum && r.checksum !== item.checksum ? <span className="ml-1 text-gold-ink">({t("adm.olderText")})</span> : null}
                {r.note ? <p className="mt-0.5 text-muted">{r.note}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {item.history.length ? (
        <section className="border-t border-border pt-4">
          <h3 className="text-[13px] font-semibold">{t("adm.history")}</h3>
          <ul className="mt-2 flex flex-col gap-1 text-[13px]">
            {item.history.map((h, i) => (
              <li key={i}>
                <span className="text-muted">{fmt(h.at, lang)}</span> · {h.actor ?? t("adm.system")} ·{" "}
                {h.from_status && h.to_status && h.from_status !== h.to_status
                  ? `${t(`status.${h.from_status}` as MessageKey)} → ${t(`status.${h.to_status}` as MessageKey)}`
                  : t(`adm.op.${h.action}` as MessageKey)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Card>
    </div>
  );
}

export function ContentTab({ me }: { me: Me }) {
  const { t } = useT();
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("awaiting_verification");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    adminFetch<{ items: Row[] }>("content", { query: { kind, status, q } })
      .then((r) => {
        setRows(r.items);
        setErr(null);
      })
      .catch((e) => setErr(errorText(t, e)));
  }, [kind, status, q, t]);
  useEffect(() => {
    const id = setTimeout(load, 200);
    return () => clearTimeout(id);
  }, [load]);

  async function sync() {
    try {
      const r = await adminFetch<{ added: number; changed: number; unchanged: number; orphaned: string[] }>("sync", { method: "POST" });
      setSyncMsg(t("adm.syncResult", { added: r.added, changed: r.changed, unchanged: r.unchanged, orphaned: r.orphaned.length }));
      load();
    } catch (e) {
      setSyncMsg(errorText(t, e));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className={cx(labelCls, "min-w-40 flex-1")}>
          {t("adm.search")}
          <span className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className={cx(inputCls, "pl-9")} />
          </span>
        </label>
        <label className={labelCls}>
          {t("adm.kind")}
          <select value={kind} onChange={(e) => setKind(e.target.value)} className={inputCls}>
            <option value="">{t("adm.all")}</option>
            {["hadith", "dua", "event", "template"].map((k) => (
              <option key={k} value={k}>
                {t(`adm.kind.${k}` as MessageKey)}
              </option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          {t("adm.status")}
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
            <option value="">{t("adm.all")}</option>
            {(["awaiting_verification", "verified", "draft", "published", "archived"] as const).map((s) => (
              <option key={s} value={s}>
                {t(`status.${s}`)}
              </option>
            ))}
          </select>
        </label>
        {can(me, "admin") ? (
          <Button variant="outline" onClick={sync}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            {t("adm.sync")}
          </Button>
        ) : null}
      </div>
      {syncMsg ? (
        <p role="status" className="text-[13px] text-muted">
          {syncMsg}
        </p>
      ) : null}
      {err ? (
        <p role="alert" className="text-[13px] text-danger">
          {err}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
        <Card className={cx("divide-y divide-border overflow-hidden", open && "hidden lg:block")}>
          {rows === null ? (
            <div className="p-4">
              <Skeleton className="h-40 w-full" />
            </div>
          ) : rows.length === 0 ? (
            <p className="p-5 text-[14px] text-muted">{t("adm.noItems")}</p>
          ) : (
            rows.map((r) => (
              <button
                key={r.key}
                type="button"
                aria-current={open === r.key ? "true" : undefined}
                onClick={() => setOpen(r.key)}
                className={cx("flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-surface-2", open === r.key && "bg-surface-2")}
              >
                <span className="flex items-center gap-2">
                  <StatusPill status={r.status} />
                  <span className="truncate font-mono text-[11px] text-muted">{r.key}</span>
                </span>
                <span className="line-clamp-2 text-[14px]">{r.title}</span>
                {r.last_review ? (
                  <span className="text-[12px] text-muted">
                    {t(`adm.decision.${r.last_review.decision}` as MessageKey)} · {r.last_review.by}
                  </span>
                ) : null}
              </button>
            ))
          )}
        </Card>
        {open ? (
          <div className="lg:sticky lg:top-32 lg:max-h-[calc(100dvh-9rem)] lg:self-start lg:overflow-y-auto">
            <Detail key={open} k={open} me={me} onChanged={load} onClose={() => setOpen(null)} />
          </div>
        ) : (
          <p className="hidden p-5 text-[14px] text-muted lg:block">{t("adm.pickItem")}</p>
        )}
      </div>
    </div>
  );
}
