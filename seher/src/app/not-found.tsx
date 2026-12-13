"use client";

import Link from "next/link";
import { SeherMark } from "@/components/brand";
import { useT } from "@/lib/prefs";

export default function NotFound() {
  const { t } = useT();
  return (
    <div className="flex flex-col items-center gap-4 py-20 text-center">
      <SeherMark className="h-12 w-12 text-primary/70 dark:text-ink/70" />
      <h1 className="font-display text-[24px] font-medium">{t("err.notFoundTitle")}</h1>
      <Link href="/" className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-[15px] font-medium text-primary-ink">
        {t("err.home")}
      </Link>
    </div>
  );
}
