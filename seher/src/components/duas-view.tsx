"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { DUA_CATEGORIES, DUA_CATEGORY_NAMES, type DuaCategory } from "@/content/duas";
import { DUAS } from "@/content/duas-all";
import { useReview, useVisibleDuas } from "@/lib/content-status";
import { useT } from "@/lib/prefs";
import { fold } from "@/lib/text";
import { DuaCard } from "./dua-card";
import { Card, cx } from "./ui";
import { ZikrLink } from "./zikr-link";


export function DuasView() {
  const { t, lang } = useT();
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const raw = params.get("c");
  const category = (DUA_CATEGORIES as readonly string[]).includes(raw ?? "") ? (raw as DuaCategory) : null;
  const [query, setQuery] = useState("");
  const VISIBLE_DUAS = useVisibleDuas(DUAS);
  const review = useReview();
  const anyUnreviewed = VISIBLE_DUAS.some((d) => review.status("dua", d.id, d) !== "published");

  const list = useMemo(() => {
    const q = fold(query.trim());
    return VISIBLE_DUAS.filter((d) => (!category || d.categories.includes(category)) && (!q || fold(`${d.transliteration[lang]} ${d.meaning[lang]} ${d.ref} ${d.context?.[lang] ?? ""}`).includes(q)));
  }, [category, query, lang, VISIBLE_DUAS]);

  useEffect(() => {
    if (!location.hash) return;
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    el?.parentElement?.scrollIntoView({ block: "start" });
  }, []);

  // With many categories the active chip can sit off-screen: bring it into view.
  const chips = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = chips.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !chips.current) return;
    const nav = chips.current.parentElement!;
    const a = el.getBoundingClientRect();
    const b = nav.getBoundingClientRect();
    nav.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
  }, [category]);

  const select = (c: DuaCategory | null) => router.replace(c ? `${path}?c=${c}` : path, { scroll: false });
  const counts = useMemo(() => Object.fromEntries(DUA_CATEGORIES.map((c) => [c, VISIBLE_DUAS.filter((d) => d.categories.includes(c)).length])), [VISIBLE_DUAS]);

  return (
    <div className="flex flex-col gap-5 animate-rise">
      <header className="pt-2">
        <h1 className="font-display text-[28px] font-medium leading-tight">{t("duas.title")}</h1>
        {anyUnreviewed ? <p className="mt-1 text-[13px] leading-relaxed text-muted">{t("duas.note")}</p> : null}
      </header>

      {VISIBLE_DUAS.length === 0 ? (
        <Card className="p-6 text-[15px] leading-relaxed text-muted">{t("duas.unpublished")}</Card>
      ) : (
        <>
          {category === null || category === "after_prayer" || category === "dhikr" ? <ZikrLink /> : null}
          <label className="relative block">
            <span className="sr-only">{t("duas.search")}</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("duas.search")}
              className="h-12 w-full rounded-full border border-border bg-surface pl-11 pr-4 text-[15px] placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </label>

          <nav aria-label={t("duas.categories")} className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
            <ul ref={chips} className="flex gap-2 pb-1 lg:flex-wrap">
              {[null, ...DUA_CATEGORIES.filter((c) => counts[c] > 0)].map((c) => (
                <li key={c ?? "all"} className="shrink-0">
                  <button
                    type="button"
                    aria-pressed={category === c}
                    onClick={() => select(c)}
                    className={cx(
                      "min-h-10 whitespace-nowrap rounded-full border px-4 text-[13px] font-medium transition-colors duration-200",
                      category === c ? "border-primary bg-primary text-primary-ink dark:border-gold dark:bg-gold dark:text-bg" : "border-border bg-surface hover:bg-surface-2",
                    )}
                  >
                    {c ? DUA_CATEGORY_NAMES[c][lang] : t("duas.all")}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          <p className="px-1 text-[12px] text-muted" role="status">
            {t("duas.count", { n: list.length })}
          </p>

          {list.length === 0 ? (
            <Card className="p-6 text-[15px] text-muted">{t("duas.empty")}</Card>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {list.map((d) => (
                <DuaCard key={d.id} dua={d} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
