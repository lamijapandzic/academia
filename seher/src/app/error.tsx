"use client";

import { useEffect } from "react";
import { SeherMark } from "@/components/brand";
import { useT } from "@/lib/prefs";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert" className="flex flex-col items-center gap-3 py-20 text-center">
      <SeherMark className="h-12 w-12 text-primary/70 dark:text-ink/70" />
      <h1 className="font-display text-[24px] font-medium">{t("err.title")}</h1>
      <p className="max-w-xs text-[15px] text-muted">{t("err.body")}</p>
      <button type="button" onClick={reset} className="mt-2 inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-[15px] font-medium text-primary-ink">
        {t("err.retry")}
      </button>
    </div>
  );
}
