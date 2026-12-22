"use client";

import { Check, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { zikrSteps, type ZikrStep } from "@/content/zikr";
import { useReview } from "@/lib/content-status";
import { useT } from "@/lib/prefs";
import { EvidenceBadge, StatusBadge } from "./evidence";
import { Badge, Button, Card, cx } from "./ui";

/** Review key of a zikr step: zikr texts are reviewed alongside the duas. */
export const zikrReviewId = (s: ZikrStep) => `zikr-${s.id}`;

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}

export function ZikrView() {
  const { t, lang } = useT();
  const review = useReview();
  const [withOptional, setWithOptional] = useState(false);
  const steps = useMemo(() => zikrSteps(withOptional).filter((s) => review.visible("dua", zikrReviewId(s), s)), [withOptional, review]);
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(0);
  const advance = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => {
    if (advance.current) clearTimeout(advance.current);
  }, []);

  const go = (i: number) => {
    if (advance.current) clearTimeout(advance.current);
    setIndex(Math.max(0, Math.min(i, steps.length)));
    setCount(0);
    heading.current?.focus({ preventScroll: true });
  };

  const done = index >= steps.length;
  const step = done ? null : steps[index];

  function tap() {
    if (!step || count >= step.count) return;
    const next = count + 1;
    setCount(next);
    if (next === step.count) {
      vibrate([30, 60, 30]);
      advance.current = setTimeout(() => go(index + 1), 600);
    } else vibrate(8);
  }

  return (
    <div className="flex flex-col gap-5 animate-rise">
      <header className="pt-2">
        <Link href="/tasbih" className="inline-flex min-h-9 items-center gap-1 text-[13px] font-medium text-muted hover:text-ink">
          <ChevronLeft className="h-4 w-4" aria-hidden />
          {t("tasbih.title")}
        </Link>
        <h1 className="mt-1 font-display text-[28px] font-medium leading-tight">{t("zikr.title")}</h1>
        <p className="mt-1 text-[13px] leading-relaxed text-muted">{t("zikr.intro")}</p>
      </header>

      {steps.length === 0 ? (
        <Card className="p-6 text-[15px] leading-relaxed text-muted">{t("zikr.unpublished")}</Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <div className="flex flex-col gap-4">
            <div>
              <div className="flex items-center justify-between px-1 text-[12px] text-muted">
                <h2 ref={heading} tabIndex={-1} className="font-medium outline-none tabular">
                  {done ? t("zikr.done") : t("zikr.step", { n: index + 1, total: steps.length })}
                </h2>
                <button type="button" onClick={() => go(0)} className="inline-flex min-h-9 items-center gap-1 rounded-full px-2 font-medium hover:bg-surface-2">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  {t("zikr.restart")}
                </button>
              </div>
              <div
                className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2"
                role="progressbar"
                aria-label={t("zikr.title")}
                aria-valuemin={0}
                aria-valuemax={steps.length}
                aria-valuenow={Math.min(index, steps.length)}
              >
                <div className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none dark:bg-gold" style={{ width: `${(Math.min(index, steps.length) / steps.length) * 100}%` }} />
              </div>
            </div>

            {step ? (
              <Card as="article" className="p-5">
                {step.lead ? (
                  <p className="mb-3 rounded-xl bg-surface-2 px-3 py-2 text-[13px] leading-relaxed">
                    <span className="text-muted">{t("zikr.lead")} </span>
                    <span className="italic">{step.lead[lang]}</span>
                    <span className="ml-2 inline-block align-middle">
                      <EvidenceBadge type="local" />
                    </span>
                  </p>
                ) : null}
                {step.arabic ? (
                  <p className="arabic max-h-[22rem] overflow-y-auto text-[26px] leading-[2.1] text-ink" lang="ar">
                    {step.arabic}
                  </p>
                ) : null}
                <p className={cx("text-[14px] italic leading-relaxed text-muted", step.arabic && "mt-3")}>
                  <span className="sr-only">{t("event.transliteration")}: </span>
                  {step.transliteration[lang]}
                </p>
                <p className="mt-3 text-[15px] leading-relaxed">
                  <span className="sr-only">{t("event.meaning")}: </span>
                  {step.meaning[lang]}
                </p>
                {step.note ? <p className="mt-2 text-[13px] leading-relaxed text-muted">{step.note[lang]}</p> : null}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {step.optional ? <Badge tone="gold">{t("zikr.optional")}</Badge> : null}
                  {step.count > 1 ? <Badge tone="gold">{t("zikr.times", { n: step.count })}</Badge> : null}
                  <EvidenceBadge type={step.evidence} />
                  <span className="text-[12px] text-muted">{step.ref}</span>
                  <StatusBadge status={review.status("dua", zikrReviewId(step), step)} />
                </div>

                {step.count > 1 ? (
                  <div className="mt-5 flex justify-center">
                    <button
                      type="button"
                      onClick={tap}
                      className="flex h-36 w-36 select-none flex-col items-center justify-center rounded-full bg-hero text-hero-ink shadow-soft transition-transform duration-150 active:scale-[0.97] motion-reduce:transition-none [touch-action:manipulation] [-webkit-tap-highlight-color:transparent]"
                    >
                      <span className="sr-only">{t("zikr.tap")}, </span>
                      {count >= step.count ? <Check className="h-10 w-10" aria-hidden /> : null}
                      <span className={cx("font-mono text-[44px] font-medium leading-none tabular", count >= step.count && "sr-only")}>{count}</span>
                      <span className="mt-1 font-mono text-[13px] opacity-80 tabular">/ {step.count}</span>
                    </button>
                  </div>
                ) : null}

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-border pt-3">
                  <Button variant="ghost" onClick={() => go(index - 1)} disabled={index === 0}>
                    <ChevronLeft className="h-4 w-4" aria-hidden />
                    {t("zikr.back")}
                  </Button>
                  <Button onClick={() => go(index + 1)}>
                    {t("zikr.next")}
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </Card>
            ) : (
              <Card className="flex flex-col items-center gap-4 p-8 text-center">
                <Check className="h-10 w-10 text-primary dark:text-gold-ink" aria-hidden />
                <p className="text-[17px] font-medium">{t("zikr.done")}</p>
                <Button variant="ghost" onClick={() => go(0)}>
                  <RotateCcw className="h-4 w-4" aria-hidden />
                  {t("zikr.restart")}
                </Button>
              </Card>
            )}
          </div>

          <Card className="h-fit p-5">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[14px]">
              <input
                type="checkbox"
                checked={withOptional}
                onChange={(e) => {
                  setWithOptional(e.target.checked);
                  go(0);
                }}
                className="h-5 w-5 accent-[var(--color-primary)]"
              />
              {t("zikr.withOptional")}
            </label>
            <h2 className="mt-3 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{t("zikr.steps")}</h2>
            <ol className="mt-2 flex flex-col gap-0.5">
              {steps.map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-current={i === index ? "step" : undefined}
                    onClick={() => go(i)}
                    className={cx("flex min-h-10 w-full items-center gap-3 rounded-xl px-2 text-left text-[14px] transition-colors", i === index ? "bg-primary/10 font-medium dark:bg-gold/15" : "hover:bg-surface-2")}
                  >
                    <span className={cx("flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] tabular", i < index ? "bg-primary text-primary-ink dark:bg-gold dark:text-bg" : "bg-surface-2 text-muted")}>
                      {i < index ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
                    </span>
                    <span className="line-clamp-1">{s.title[lang]}</span>
                    {s.count > 1 ? <span className="ml-auto font-mono text-[12px] text-muted tabular">×{s.count}</span> : null}
                  </button>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-[12px] text-muted">{t("tasbih.private")}</p>
          </Card>
        </div>
      )}
    </div>
  );
}
