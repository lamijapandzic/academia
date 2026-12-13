"use client";

import { LogOut, ShieldCheck } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { MessageKey } from "@/lib/i18n/messages";
import { setPrefs, useT } from "@/lib/prefs";
import { SeherMark } from "../brand";
import { Button, Card, Segmented, Skeleton, cx } from "../ui";
import { AdminError, adminFetch, can, type Me } from "./api";
import { AuditTab } from "./audit-tab";
import { ContentTab } from "./content-tab";
import { DashboardTab } from "./dashboard-tab";
import { DatesTab } from "./dates-tab";
import { StaffTab } from "./staff-tab";

type Tab = "overview" | "content" | "dates" | "staff" | "audit" | "account";
const TABS: { id: Tab; key: MessageKey; admin?: boolean }[] = [
  { id: "overview", key: "adm.tab.overview" },
  { id: "content", key: "adm.tab.content" },
  { id: "dates", key: "adm.tab.dates" },
  { id: "staff", key: "adm.tab.staff", admin: true },
  { id: "audit", key: "adm.tab.audit", admin: true },
  { id: "account", key: "adm.tab.account" },
];

export const inputCls = "h-11 w-full rounded-xl border border-border bg-surface px-3 text-[15px] text-ink focus:border-primary focus:outline-none";
export const labelCls = "flex flex-col gap-1 text-[13px] text-muted";

export function errorText(t: (k: MessageKey) => string, e: unknown): string {
  const code = e instanceof AdminError ? e.code : "error";
  const key = `adm.err.${code}` as MessageKey;
  const text = t(key);
  return text === key ? t("adm.err.error") : text;
}

function LoginForm({ onDone }: { onDone: () => void }) {
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await adminFetch("login", { method: "POST", body: { email, password } });
      onDone();
    } catch (x) {
      setErr(errorText(t, x));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="mx-auto mt-10 w-full max-w-sm p-6">
      <h1 className="font-display text-[24px] font-medium">{t("adm.login")}</h1>
      <p className="mt-1 text-[13px] text-muted">{t("adm.loginHint")}</p>
      <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
        <label className={labelCls}>
          {t("adm.email")}
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
        </label>
        <label className={labelCls}>
          {t("adm.password")}
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={inputCls} />
        </label>
        {err ? (
          <p role="alert" className="text-[13px] text-danger">
            {err}
          </p>
        ) : null}
        <Button type="submit" disabled={busy}>
          {t("adm.signIn")}
        </Button>
      </form>
    </Card>
  );
}

export function PasswordForm({ forced, onDone }: { forced: boolean; onDone: () => void }) {
  const { t } = useT();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== repeat) return setMsg({ text: t("adm.err.mismatch"), ok: false });
    try {
      await adminFetch("password", { method: "POST", body: { current, next } });
      setMsg({ text: t("adm.passwordChanged"), ok: true });
      setCurrent("");
      setNext("");
      setRepeat("");
      onDone();
    } catch (x) {
      setMsg({ text: errorText(t, x), ok: false });
    }
  }
  return (
    <Card className="w-full max-w-md p-6">
      <h2 className="text-[18px] font-semibold">{t("adm.changePassword")}</h2>
      {forced ? <p className="mt-1 text-[13px] text-muted">{t("adm.mustChange")}</p> : null}
      <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
        <label className={labelCls}>
          {t("adm.currentPassword")}
          <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} className={inputCls} />
        </label>
        <label className={labelCls}>
          {t("adm.newPassword")}
          <input type="password" autoComplete="new-password" required minLength={12} value={next} onChange={(e) => setNext(e.target.value)} className={inputCls} />
        </label>
        <label className={labelCls}>
          {t("adm.repeatPassword")}
          <input type="password" autoComplete="new-password" required minLength={12} value={repeat} onChange={(e) => setRepeat(e.target.value)} className={inputCls} />
        </label>
        <p className="text-[12px] text-muted">{t("adm.passwordRule")}</p>
        {msg ? (
          <p role={msg.ok ? "status" : "alert"} className={cx("text-[13px]", msg.ok ? "text-muted" : "text-danger")}>
            {msg.text}
          </p>
        ) : null}
        <Button type="submit">{t("adm.save")}</Button>
      </form>
    </Card>
  );
}

export function AdminApp() {
  const { t, lang } = useT();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const [me, setMe] = useState<Me | null | "anon" | "unavailable">(null);
  const tab = (TABS.find((x) => x.id === params.get("tab"))?.id ?? "overview") as Tab;

  const load = useCallback(() => {
    adminFetch<{ user: Me }>("me")
      .then((r) => setMe(r.user))
      .catch((e) => setMe(e instanceof AdminError && e.status === 503 ? "unavailable" : "anon"));
  }, []);
  useEffect(load, [load]);

  const go = (id: Tab) => router.replace(`${path}?tab=${id}`, { scroll: false });

  async function signOut() {
    await adminFetch("logout", { method: "POST" }).catch(() => undefined);
    setMe("anon");
  }

  return (
    <div className="min-h-dvh bg-bg">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <SeherMark className="h-7 w-7 text-primary dark:text-gold" />
          <p className="flex-1 text-[15px] font-semibold">
            Seher <span className="font-normal text-muted">· {t("adm.title")}</span>
          </p>
          <Segmented
            label={t("set.language")}
            value={lang}
            onChange={(l) => setPrefs({ lang: l })}
            options={[
              { value: "bs", label: "BS" },
              { value: "tr", label: "TR" },
            ]}
          />
          {me && typeof me === "object" ? (
            <button type="button" onClick={signOut} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium hover:bg-surface-2">
              <LogOut className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">{t("adm.signOut")}</span>
              <span className="sr-only sm:hidden">{t("adm.signOut")}</span>
            </button>
          ) : null}
        </div>
        {me && typeof me === "object" && !me.mustChangePassword ? (
          <nav aria-label={t("adm.title")} className="mx-auto max-w-6xl overflow-x-auto px-4">
            <ul className="flex gap-1">
              {TABS.filter((x) => !x.admin || can(me, "admin")).map((x) => (
                <li key={x.id}>
                  <button
                    type="button"
                    aria-current={tab === x.id ? "page" : undefined}
                    onClick={() => go(x.id)}
                    className={cx("min-h-11 whitespace-nowrap border-b-2 px-3 text-[14px] font-medium", tab === x.id ? "border-primary text-ink dark:border-gold" : "border-transparent text-muted hover:text-ink")}
                  >
                    {t(x.key)}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </header>

      <main id="main" className="mx-auto max-w-6xl px-4 py-6">
        {me === null ? (
          <Skeleton className="h-64 w-full" />
        ) : me === "unavailable" ? (
          <Card className="mx-auto mt-10 flex max-w-lg gap-3 p-6">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-gold-ink" aria-hidden />
            <p className="text-[15px] leading-relaxed">{t("adm.unavailable")}</p>
          </Card>
        ) : me === "anon" ? (
          <LoginForm onDone={load} />
        ) : me.mustChangePassword ? (
          <div className="mx-auto mt-6 flex max-w-md justify-center">
            <PasswordForm forced onDone={load} />
          </div>
        ) : (
          <>
            <p className="mb-5 text-[13px] text-muted">
              {me.name} · {t(`adm.role.${me.role}`)}
            </p>
            {tab === "overview" ? <DashboardTab onGo={go} /> : null}
            {tab === "content" ? <ContentTab me={me} /> : null}
            {tab === "dates" ? <DatesTab me={me} /> : null}
            {tab === "staff" && can(me, "admin") ? <StaffTab me={me} /> : null}
            {tab === "audit" && can(me, "admin") ? <AuditTab /> : null}
            {tab === "account" ? <PasswordForm forced={false} onDone={() => undefined} /> : null}
          </>
        )}
      </main>
    </div>
  );
}
