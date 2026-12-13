"use client";

import { BookHeart, CalendarDays, CircleDot, Clock, House, Moon, NotebookPen, ScrollText, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { applyDocumentPrefs, usePrefs, useT } from "@/lib/prefs";
import type { MessageKey } from "@/lib/i18n/messages";
import { SeherMark, Wordmark } from "./brand";
import { Onboarding } from "./onboarding";
import { PushSync } from "./push-sync";
import { cx } from "./ui";

const NAV: { href: string; key: MessageKey; icon: typeof House }[] = [
  { href: "/", key: "nav.home", icon: House },
  { href: "/prayer", key: "nav.prayer", icon: Clock },
  { href: "/calendar", key: "nav.calendar", icon: CalendarDays },
  { href: "/duas", key: "nav.duas", icon: BookHeart },
  { href: "/settings", key: "nav.settings", icon: Settings },
];

/** Desktop sidebar has room for the secondary sections too. */
const SIDEBAR: typeof NAV = [
  ...NAV.slice(0, 4),
  { href: "/ramadan", key: "nav.ramadan", icon: Moon },
  { href: "/hadith", key: "nav.hadith", icon: ScrollText },
  { href: "/tasbih", key: "nav.tasbih", icon: CircleDot },
  { href: "/tracker", key: "nav.tracker", icon: NotebookPen },
  NAV[4],
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
}

function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg" aria-busy="true">
      <SeherMark className="h-14 w-14 text-primary opacity-80 dark:text-ink" />
    </div>
  );
}

function OfflineNotice() {
  const { t } = useT();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  if (!offline) return null;
  return (
    <div role="status" className="bg-surface-2 px-4 py-2 text-center text-[13px] text-muted">
      {t("err.offline")}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const prefs = usePrefs();
  const { t } = useT();
  const path = usePathname();

  useEffect(() => {
    if (!prefs) return;
    applyDocumentPrefs(prefs);
    if (prefs.theme !== "system") return;
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyDocumentPrefs(prefs);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [prefs]);

  // The editorial panel has its own layout and needs no onboarding.
  if (path.startsWith("/admin")) return <>{children}</>;
  if (!prefs) return <Splash />;
  if (!prefs.onboarded) return <Onboarding />;

  return (
    <div className="min-h-dvh lg:flex">
      <PushSync />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2">
        {t("nav.main")}
      </a>

      {/* Desktop sidebar (secondary experience) */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-surface/60 px-5 py-6 lg:flex">
        <Link href="/" className="mb-8 px-2">
          <Wordmark />
        </Link>
        <nav aria-label={t("nav.main")} className="flex flex-col gap-1">
          {SIDEBAR.map(({ href, key, icon: Icon }) => {
            const active = isActive(path, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] transition-colors",
                  active ? "bg-primary text-primary-ink" : "text-ink hover:bg-surface-2",
                )}
              >
                <Icon className="h-[18px] w-[18px]" aria-hidden />
                {t(key)}
              </Link>
            );
          })}
        </nav>
        <p className="mt-auto px-2 text-[12px] leading-relaxed text-muted">{t("app.tagline")}</p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineNotice />
        <main id="main" className="mx-auto w-full max-w-xl flex-1 px-4 pb-28 pt-4 safe-top lg:max-w-5xl lg:px-10 lg:pb-12 lg:pt-10">
          {children}
        </main>
      </div>

      {/* Mobile tab bar (primary experience) */}
      <nav
        aria-label={t("nav.main")}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/90 backdrop-blur-md safe-bottom lg:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {NAV.map(({ href, key, icon: Icon }) => {
            const active = isActive(path, href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                    active ? "text-primary dark:text-gold-ink" : "text-muted hover:text-ink",
                  )}
                >
                  <span className={cx("flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-200", active && "bg-primary/10 dark:bg-gold/15")}>
                    <Icon className="h-5 w-5" aria-hidden strokeWidth={active ? 2.2 : 1.8} />
                  </span>
                  {t(key)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
