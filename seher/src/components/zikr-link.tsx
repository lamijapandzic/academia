"use client";

import { ChevronRight, ListOrdered } from "lucide-react";
import Link from "next/link";
import { useT } from "@/lib/prefs";
import { cx } from "./ui";

/** Entry point to the guided zikr after prayer. */
export function ZikrLink({ className }: { className?: string }) {
  const { t } = useT();
  return (
    <Link
      href="/tasbih/zikr"
      className={cx("flex min-h-14 items-center gap-3 rounded-[var(--radius-card)] border border-border bg-surface px-4 py-3 shadow-soft transition-colors hover:bg-surface-2", className)}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary dark:bg-gold/15 dark:text-gold-ink">
        <ListOrdered className="h-5 w-5" aria-hidden />
      </span>
      <span className="flex-1">
        <span className="block text-[15px] font-medium">{t("zikr.open")}</span>
        <span className="block text-[13px] text-muted">{t("zikr.openHint")}</span>
      </span>
      <ChevronRight className="h-4 w-4 text-muted" aria-hidden />
    </Link>
  );
}
