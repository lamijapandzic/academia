"use client";

import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import type { Lang } from "@/content/types";
import { setPrefs, usePrefs, useT } from "@/lib/prefs";
import { SeherMark } from "./brand";
import { CityPicker } from "./city-picker";
import { GeoPattern } from "./pattern";
import { Button, cx } from "./ui";

const TOTAL = 3;

export function Onboarding() {
  const prefs = usePrefs();
  const { t } = useT();
  const [step, setStep] = useState(1);
  const [name, setName] = useState(prefs?.name ?? "");
  if (!prefs) return null;

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      {step === 1 ? (
        <div className="relative flex flex-1 flex-col overflow-hidden bg-hero text-hero-ink safe-top">
          <GeoPattern opacity={0.06} className="text-hero-ink" />
          <div className="relative flex flex-1 flex-col items-center justify-center px-8 pt-16 text-center animate-rise">
            <SeherMark className="h-20 w-20 text-hero-ink" />
            <h1 className="mt-6 font-display text-[34px] font-medium leading-tight tracking-[-0.01em]">{t("onb.welcomeTitle")}</h1>
            <p className="mt-3 max-w-xs text-[16px] leading-relaxed text-hero-muted">{t("onb.welcomeBody")}</p>
          </div>
          <div className="relative rounded-t-[28px] bg-bg px-6 pb-8 pt-6 text-ink safe-bottom">
            <p className="mb-3 text-center text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{t("onb.chooseLanguage")}</p>
            <div className="mb-5 grid grid-cols-2 gap-3" role="radiogroup" aria-label={t("onb.chooseLanguage")}>
              {(["bs", "tr"] as Lang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={prefs.lang === l}
                  onClick={() => setPrefs({ lang: l })}
                  className={cx(
                    "min-h-12 rounded-2xl border text-[16px] font-medium transition-colors",
                    prefs.lang === l ? "border-primary bg-primary text-primary-ink" : "border-border bg-surface text-ink hover:bg-surface-2",
                  )}
                >
                  {t(`lang.${l}`)}
                </button>
              ))}
            </div>
            <Button className="w-full" onClick={() => setStep(2)}>
              {t("onb.continue")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pb-8 pt-6 safe-top safe-bottom animate-rise" key={step}>
          <div className="mb-6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              aria-label={t("onb.back")}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-surface-2"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </button>
            <span className="text-[13px] text-muted">{t("onb.step", { n: step, total: TOTAL })}</span>
            <span className="w-11" />
          </div>

          {step === 2 ? (
            <>
              <h1 className="font-display text-[28px] font-medium leading-tight">{t("onb.cityTitle")}</h1>
              <p className="mb-5 mt-2 text-[15px] text-muted">{t("onb.cityBody")}</p>
              <CityPicker value={prefs.cityId} onChange={(c) => setPrefs({ cityId: c.id })} />
              <div className="mt-auto pt-6">
                <Button className="w-full" disabled={!prefs.cityId} onClick={() => setStep(3)}>
                  {t("onb.continue")}
                </Button>
              </div>
            </>
          ) : (
            <form
              className="flex flex-1 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                setPrefs({ name: name.trim(), onboarded: true });
              }}
            >
              <h1 className="font-display text-[28px] font-medium leading-tight">{t("onb.nameTitle")}</h1>
              <p className="mb-5 mt-2 text-[15px] text-muted">{t("onb.nameBody")}</p>
              <label className="block">
                <span className="sr-only">{t("onb.namePlaceholder")}</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={40}
                  autoComplete="given-name"
                  placeholder={t("onb.namePlaceholder")}
                  className="h-12 w-full rounded-2xl border border-border bg-surface px-4 text-[16px] text-ink placeholder:text-muted focus:border-primary focus:outline-none"
                />
              </label>
              <div className="mt-auto pt-6">
                <Button type="submit" className="w-full">
                  {t("onb.finish")}
                </Button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
