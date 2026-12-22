"use client";

import { RotateCcw } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DHIKR } from "@/content/dhikr";
import { coreDuaById, type DuaEntry } from "@/content/duas";
import { useReview } from "@/lib/content-status";
import { useT } from "@/lib/prefs";
import { useDay } from "@/lib/use-day";
import { Button, Card, Skeleton, cx } from "./ui";
import { ZikrLink } from "./zikr-link";

interface TasbihState {
  count: number;
  rounds: number;
  /** 0 = no target. */
  target: number;
  dhikr: string;
  day: string;
  dayTotal: number;
}

const KEY = "seher.tasbih.v1";
const PRESETS = [33, 99, 100, 0];

function load(): TasbihState {
  const base: TasbihState = { count: 0, rounds: 0, target: 33, dhikr: "subhanallah", day: "", dayTotal: 0 };
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<TasbihState> | null;
    if (!r) return base;
    const n = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : 0);
    return {
      count: n(r.count, 1e6),
      rounds: n(r.rounds, 1e5),
      target: typeof r.target === "number" ? n(r.target, 10000) : 33,
      dhikr: typeof r.dhikr === "string" ? r.dhikr.slice(0, 60) : base.dhikr,
      day: typeof r.day === "string" ? r.day : "",
      dayTotal: n(r.dayTotal, 1e7),
    };
  } catch {
    return base;
  }
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* unsupported */
  }
}

export function TasbihView() {
  const { t, lang } = useT();
  const day = useDay();
  const params = useSearchParams();
  const review = useReview();
  const [s, setS] = useState<TasbihState | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const applied = useRef(false);
  // The full dua library is large; load it only when the counter is used for a dua.
  const [duaById, setDuaById] = useState<((id: string) => DuaEntry | undefined) | null>(null);

  useEffect(() => {
    let live = true;
    const stored = load().dhikr;
    const wanted = params.get("dua") ?? (stored.startsWith("dua:") ? stored.slice(4) : null);
    if (!wanted || coreDuaById(wanted)) setDuaById(() => coreDuaById);
    else
      import("@/content/duas-all")
        .then((m) => live && setDuaById(() => m.duaById))
        .catch(() => live && setDuaById(() => coreDuaById));
    return () => {
      live = false;
    };
  }, [params]);

  const today = day?.wall.date ?? null;

  useEffect(() => {
    if (!today || !duaById || applied.current) return;
    applied.current = true;
    const st = load();
    if (st.day !== today) {
      st.day = today;
      st.dayTotal = 0;
    }
    const dua = params.get("dua");
    const target = Number(params.get("target"));
    if (dua && duaById(dua) && review.visible("dua", dua, duaById(dua)!)) {
      if (st.dhikr !== `dua:${dua}`) {
        st.count = 0;
        st.rounds = 0;
      }
      st.dhikr = `dua:${dua}`;
      st.target = Number.isInteger(target) && target > 0 && target <= 10000 ? target : 0;
    } else if (Number.isInteger(target) && target > 0 && target <= 10000) {
      st.target = target;
    }
    setS(st);
  }, [today, params, review, duaById]);

  useEffect(() => {
    if (!s) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* private mode */
    }
  }, [s]);

  if (!s || !today || !duaById) return <Skeleton className="mt-2 h-[28rem] w-full rounded-[var(--radius-card)]" />;

  const dua = s.dhikr.startsWith("dua:") ? duaById(s.dhikr.slice(4)) : undefined;
  const phrase = DHIKR.find((d) => d.id === s.dhikr);
  const done = s.target > 0 && s.count >= s.target;
  const progress = s.target > 0 ? Math.min(1, s.count / s.target) : 0;

  function tap() {
    if (!s || !today) return;
    const reached = s.target > 0 && s.count >= s.target;
    const count = reached ? 1 : s.count + 1;
    const rounds = reached ? s.rounds + 1 : s.rounds;
    const dayTotal = (s.day === today ? s.dayTotal : 0) + 1;
    vibrate(s.target > 0 && count === s.target ? [30, 60, 30] : 8);
    setS({ ...s, count, rounds, dayTotal, day: today });
  }

  const choose = (patch: Partial<TasbihState>) => setS((p) => (p ? { ...p, ...patch } : p));
  const R = 108;
  const C = 2 * Math.PI * R;

  return (
    <div className="flex flex-col gap-5 animate-rise">
      <header className="flex items-center justify-between pt-2">
        <h1 className="font-display text-[28px] font-medium leading-tight">{t("tasbih.title")}</h1>
        <Button
          variant="ghost"
          onClick={() => {
            if (s.count === 0 || confirm(t("tasbih.resetConfirm"))) choose({ count: 0, rounds: 0 });
          }}
        >
          <RotateCcw className="h-4 w-4" aria-hidden />
          {t("tasbih.reset")}
        </Button>
      </header>

      <ZikrLink />

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card className="flex flex-col items-center gap-4 p-6">
          <div className="min-h-[5.5rem] text-center">
            {dua ? (
              <>
                <p className="arabic line-clamp-2 text-[22px] leading-[1.9]" lang="ar">
                  {dua.arabic}
                </p>
                <p className="mt-1 line-clamp-2 text-[13px] italic text-muted">{dua.transliteration[lang]}</p>
              </>
            ) : phrase ? (
              <>
                <p className="arabic text-[30px] leading-[1.8]" lang="ar">
                  {phrase.arabic}
                </p>
                <p className="text-[14px] text-muted">{phrase.transliteration[lang]}</p>
              </>
            ) : (
              <p className="pt-6 text-[14px] text-muted">{t("tasbih.free")}</p>
            )}
          </div>

          <button
            type="button"
            onClick={tap}
            className="relative flex h-64 w-64 select-none items-center justify-center rounded-full bg-hero text-hero-ink shadow-soft transition-transform duration-150 active:scale-[0.97] motion-reduce:transition-none [touch-action:manipulation] [-webkit-tap-highlight-color:transparent]"
          >
            <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 240 240" aria-hidden>
              <circle cx="120" cy="120" r={R} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="6" />
              {s.target > 0 ? (
                <circle
                  cx="120"
                  cy="120"
                  r={R}
                  fill="none"
                  stroke="var(--gold)"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={C}
                  strokeDashoffset={C * (1 - progress)}
                  className="transition-[stroke-dashoffset] duration-200 motion-reduce:transition-none"
                />
              ) : null}
            </svg>
            <span className="sr-only">{t("tasbih.increment", { n: s.count })}</span>
            <span className="relative flex flex-col items-center" aria-hidden>
              <span className="text-[72px] font-light leading-none tabular">{s.count}</span>
              <span className="mt-2 text-[13px] text-hero-muted tabular">{s.target > 0 ? `/ ${s.target}` : t("tasbih.tap")}</span>
            </span>
          </button>

          <p role="status" aria-live="polite" className={cx("min-h-5 text-[14px] font-medium", done ? "text-primary dark:text-gold-ink" : "text-muted")}>
            {done ? t("tasbih.done") : s.rounds > 0 ? t("tasbih.rounds", { n: s.rounds }) : ""}
          </p>
          <p className="text-[12px] text-muted tabular">{t("tasbih.total", { n: s.dayTotal })}</p>
        </Card>

        <div className="flex flex-col gap-5">
          <Card className="p-5">
            <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{t("tasbih.target")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={s.target === p && !customOpen}
                  onClick={() => {
                    setCustomOpen(false);
                    choose({ target: p });
                  }}
                  className={cx(
                    "min-h-10 rounded-full border px-4 text-[13px] font-medium tabular transition-colors duration-200",
                    s.target === p && !customOpen ? "border-primary bg-primary text-primary-ink dark:border-gold dark:bg-gold dark:text-bg" : "border-border bg-surface hover:bg-surface-2",
                  )}
                >
                  {p === 0 ? t("tasbih.none") : p}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={customOpen || !PRESETS.includes(s.target)}
                onClick={() => setCustomOpen(true)}
                className={cx(
                  "min-h-10 rounded-full border px-4 text-[13px] font-medium transition-colors duration-200",
                  customOpen || !PRESETS.includes(s.target) ? "border-primary bg-primary text-primary-ink dark:border-gold dark:bg-gold dark:text-bg" : "border-border bg-surface hover:bg-surface-2",
                )}
              >
                {t("tasbih.custom")}
              </button>
            </div>
            {customOpen || !PRESETS.includes(s.target) ? (
              <label className="mt-3 flex items-center gap-3 text-[14px]">
                {t("tasbih.target")}
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={10000}
                  value={s.target || ""}
                  onChange={(e) => {
                    const n = Math.floor(Number(e.target.value));
                    if (n >= 1 && n <= 10000) choose({ target: n });
                  }}
                  className="h-10 w-28 rounded-xl border border-border bg-surface px-3 text-[15px] tabular"
                />
              </label>
            ) : null}
          </Card>

          <Card className="p-5">
            <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{t("tasbih.dhikr")}</p>
            <div className="mt-3 flex flex-col gap-1" role="radiogroup" aria-label={t("tasbih.dhikr")}>
              {[...(dua ? [{ id: s.dhikr, label: dua.transliteration[lang] }] : []), ...DHIKR.map((d) => ({ id: d.id, label: d.transliteration[lang] })), { id: "free", label: t("tasbih.free") }].map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={s.dhikr === o.id}
                  onClick={() => {
                    if (o.id !== s.dhikr) choose({ dhikr: o.id, count: 0, rounds: 0 });
                  }}
                  className={cx(
                    "flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-[15px] transition-colors",
                    s.dhikr === o.id ? "bg-primary/10 font-medium dark:bg-gold/15" : "hover:bg-surface-2",
                  )}
                >
                  <span className={cx("h-2 w-2 shrink-0 rounded-full", s.dhikr === o.id ? "bg-primary dark:bg-gold" : "bg-border")} aria-hidden />
                  <span className="line-clamp-1">{o.label}</span>
                </button>
              ))}
            </div>
          </Card>
          <p className="px-1 text-[12px] text-muted">{t("tasbih.private")}</p>
        </div>
      </div>
    </div>
  );
}
