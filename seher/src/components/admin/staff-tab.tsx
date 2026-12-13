"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useT } from "@/lib/prefs";
import { Badge, Button, Card, SectionTitle, Skeleton, cx } from "../ui";
import { adminFetch, type Me, type Role } from "./api";
import { errorText, inputCls, labelCls } from "./admin-app";

interface StaffRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  disabled: boolean;
  locked: boolean;
  last_seen: string | null;
}

export function StaffTab({ me }: { me: Me }) {
  const { t } = useT();
  const [rows, setRows] = useState<StaffRow[] | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("reviewer");
  const [secret, setSecret] = useState<{ who: string; password: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    adminFetch<{ staff: StaffRow[] }>("staff")
      .then((r) => setRows(r.staff))
      .catch((e) => setMsg(errorText(t, e)));
  }, [t]);
  useEffect(load, [load]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const r = await adminFetch<{ password: string }>("staff", { method: "POST", body: { email, name, role } });
      setSecret({ who: email.toLowerCase(), password: r.password });
      setEmail("");
      setName("");
      load();
    } catch (x) {
      setMsg(errorText(t, x));
    }
  }

  async function toggle(r: StaffRow) {
    if (!r.disabled && !confirm(t("adm.disableConfirm", { name: r.name }))) return;
    try {
      await adminFetch("staff-disable", { method: "POST", body: { id: r.id, disabled: !r.disabled } });
      load();
    } catch (x) {
      setMsg(errorText(t, x));
    }
  }

  async function reset(r: StaffRow) {
    if (!confirm(t("adm.resetConfirm", { name: r.name }))) return;
    try {
      const x = await adminFetch<{ password: string }>("staff-reset", { method: "POST", body: { id: r.id } });
      setSecret({ who: r.email, password: x.password });
      load();
    } catch (x) {
      setMsg(errorText(t, x));
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
      <section aria-labelledby="s-new">
        <SectionTitle id="s-new">{t("adm.newMember")}</SectionTitle>
        <Card className="p-5">
          <form onSubmit={create} className="flex flex-col gap-3">
            <label className={labelCls}>
              {t("adm.name")}
              <input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
            </label>
            <label className={labelCls}>
              {t("adm.email")}
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
            </label>
            <label className={labelCls}>
              {t("adm.role")}
              <select value={role} onChange={(e) => setRole(e.target.value as Role)} className={inputCls}>
                {(["editor", "reviewer", "admin"] as const).map((r) => (
                  <option key={r} value={r}>
                    {t(`adm.role.${r}`)}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-[12px] leading-relaxed text-muted">{t("adm.rolesHelp")}</p>
            <Button type="submit">{t("adm.create")}</Button>
          </form>
          {secret ? (
            <div role="status" className="mt-4 rounded-xl border border-gold/40 bg-gold/10 p-3 text-[13px]">
              <p>{t("adm.oneTime", { who: secret.who })}</p>
              <p className="mt-1 select-all break-all font-mono text-[15px]">{secret.password}</p>
            </div>
          ) : null}
          {msg ? (
            <p role="alert" className="mt-3 text-[13px] text-danger">
              {msg}
            </p>
          ) : null}
        </Card>
      </section>

      <section aria-labelledby="s-list">
        <SectionTitle id="s-list">{t("adm.tab.staff")}</SectionTitle>
        <Card className="divide-y divide-border">
          {rows === null ? (
            <div className="p-4">
              <Skeleton className="h-32 w-full" />
            </div>
          ) : (
            rows.map((r) => (
              <div key={r.id} className={cx("flex flex-wrap items-center justify-between gap-3 p-4", r.disabled && "opacity-60")}>
                <div className="min-w-0">
                  <p className="text-[14px] font-medium">{r.name}</p>
                  <p className="truncate text-[12px] text-muted">{r.email}</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <Badge tone={r.role === "admin" ? "gold" : "neutral"}>{t(`adm.role.${r.role}`)}</Badge>
                    {r.disabled ? <Badge>{t("adm.disabled")}</Badge> : null}
                    {r.locked ? <Badge>{t("adm.locked")}</Badge> : null}
                  </div>
                </div>
                {r.id !== me.id ? (
                  <div className="flex gap-1">
                    <button type="button" onClick={() => reset(r)} className="min-h-9 rounded-full px-3 text-[12px] font-medium hover:bg-surface-2">
                      {t("adm.resetPassword")}
                    </button>
                    <button type="button" onClick={() => toggle(r)} className={cx("min-h-9 rounded-full px-3 text-[12px] font-medium hover:bg-surface-2", !r.disabled && "text-danger")}>
                      {r.disabled ? t("adm.enable") : t("adm.disable")}
                    </button>
                  </div>
                ) : (
                  <span className="text-[12px] text-muted">{t("adm.you")}</span>
                )}
              </div>
            ))
          )}
        </Card>
      </section>
    </div>
  );
}
