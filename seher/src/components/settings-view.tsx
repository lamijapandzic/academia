"use client";

import { Bell, BookOpen, ChevronRight, Download, Info, Lock, Trash2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { Lang } from "@/content/types";
import { resetPrefs, setPrefs, usePrefs, useT, type Theme } from "@/lib/prefs";
import { CityPicker } from "./city-picker";
import { Button, Card, SectionTitle, Segmented, Skeleton } from "./ui";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function useInstallPrompt() {
  const [evt, setEvt] = useState<InstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(matchMedia("(display-mode: standalone)").matches);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as InstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);
  return { evt, ios, installed, clear: () => setEvt(null) };
}

function Row({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3 p-5">
      <span className="mt-0.5 text-gold-ink">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium">{title}</p>
        <div className="mt-1 text-[13px] leading-relaxed text-muted">{children}</div>
      </div>
    </div>
  );
}

export function SettingsView() {
  const prefs = usePrefs();
  const { t } = useT();
  const install = useInstallPrompt();
  const [name, setName] = useState(prefs?.name ?? "");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (location.hash === "#city") document.getElementById("city")?.scrollIntoView({ block: "start" });
  }, []);

  if (!prefs) return <Skeleton className="mt-2 h-96 w-full rounded-[var(--radius-card)]" />;

  return (
    <div className="flex flex-col gap-6 animate-rise">
      <h1 className="pt-2 font-display text-[28px] font-medium leading-tight">{t("set.title")}</h1>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <section aria-labelledby="s-lang">
            <SectionTitle id="s-lang">{t("set.language")}</SectionTitle>
            <Segmented<Lang>
              label={t("set.language")}
              value={prefs.lang}
              onChange={(lang) => setPrefs({ lang })}
              options={[
                { value: "bs", label: t("lang.bs") },
                { value: "tr", label: t("lang.tr") },
              ]}
            />
          </section>

          <section aria-labelledby="s-theme">
            <SectionTitle id="s-theme">{t("set.theme")}</SectionTitle>
            <Segmented<Theme>
              label={t("set.theme")}
              value={prefs.theme}
              onChange={(theme) => setPrefs({ theme })}
              options={[
                { value: "system", label: t("set.themeSystem") },
                { value: "light", label: t("set.themeLight") },
                { value: "dark", label: t("set.themeDark") },
              ]}
            />
          </section>

          <section aria-labelledby="s-name">
            <SectionTitle id="s-name">{t("set.name")}</SectionTitle>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                setPrefs({ name: name.trim() });
                setSaved(true);
                setTimeout(() => setSaved(false), 1800);
              }}
            >
              <label className="flex-1">
                <span className="sr-only">{t("set.name")}</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  placeholder={t("onb.namePlaceholder")}
                  className="h-11 w-full rounded-full border border-border bg-surface px-4 text-[15px] placeholder:text-muted focus:border-primary focus:outline-none"
                />
              </label>
              <Button type="submit" variant="outline">
                {saved ? t("set.saved") : t("set.save")}
              </Button>
            </form>
          </section>

          <section aria-labelledby="city" className="scroll-mt-6">
            <SectionTitle id="city">{t("set.city")}</SectionTitle>
            <CityPicker value={prefs.cityId} onChange={(c) => setPrefs({ cityId: c.id })} />
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <Card className="divide-y divide-border">
            <Row icon={<Bell className="h-4 w-4" />} title={t("set.notifications")}>
              {t("set.notificationsBody")}
              <Link href="/settings/notifications" className="mt-2 flex min-h-10 items-center gap-1 font-medium text-primary underline-offset-4 hover:underline dark:text-gold-ink">
                {t("notif.manage")}
                <ChevronRight className="h-4 w-4" aria-hidden />
              </Link>
            </Row>
            {!install.installed ? (
              <Row icon={<Download className="h-4 w-4" />} title={t("set.install")}>
                {install.evt ? (
                  <Button
                    variant="outline"
                    className="mt-2"
                    onClick={async () => {
                      await install.evt?.prompt();
                      install.clear();
                    }}
                  >
                    {t("set.install")}
                  </Button>
                ) : install.ios ? (
                  t("set.installHintIos")
                ) : (
                  t("set.installHintOther")
                )}
              </Row>
            ) : null}
            <Row icon={<Lock className="h-4 w-4" />} title={t("set.privacy")}>
              {t("set.privacyBody")}
            </Row>
            <Row icon={<Info className="h-4 w-4" />} title={t("set.about")}>
              {t("set.aboutBody")}
              <span className="mt-2 block text-[12px]">{t("set.version", { v: "0.1.0" })}</span>
            </Row>
            <Row icon={<BookOpen className="h-4 w-4" />} title={t("set.sources")}>
              {t("set.sourcesQuran")}{" "}
              <a href="https://tanzil.net" target="_blank" rel="noopener noreferrer" className="text-ink underline underline-offset-2">
                tanzil.net
              </a>
              . {t("set.sourcesHadith")}
            </Row>
          </Card>

          <Button
            variant="ghost"
            className="self-start text-danger"
            onClick={() => {
              if (confirm(t("set.resetConfirm"))) resetPrefs();
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            {t("set.reset")}
          </Button>
        </div>
      </div>
    </div>
  );
}
