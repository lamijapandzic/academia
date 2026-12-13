"use client";

import { Check, LocateFixed, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { CITIES, nearestCity, type City } from "@/lib/domain/cities";
import { useT } from "@/lib/prefs";
import { cx } from "./ui";

function fold(s: string) {
  return s
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i")
    .replace(/đ/g, "d");
}

export function CityPicker({ value, onChange }: { value: string | null; onChange: (city: City) => void }) {
  const { t } = useT();
  const [q, setQ] = useState("");
  const [geo, setGeo] = useState<{ state: "idle" | "busy" | "error" | "ok"; msg?: string }>({ state: "idle" });

  const groups = useMemo(() => {
    const f = fold(q.trim());
    const list = f ? CITIES.filter((c) => fold(c.name).includes(f)) : CITIES;
    return (["BA", "TR"] as const).map((country) => ({ country, cities: list.filter((c) => c.country === country) }));
  }, [q]);
  const empty = groups.every((g) => g.cities.length === 0);

  function detect() {
    if (!("geolocation" in navigator)) {
      setGeo({ state: "error", msg: t("geo.unsupported") });
      return;
    }
    setGeo({ state: "busy" });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const city = nearestCity(pos.coords.latitude, pos.coords.longitude);
        if (!city) {
          setGeo({ state: "error", msg: t("geo.far") });
          return;
        }
        onChange(city);
        setGeo({ state: "ok", msg: t("geo.found", { city: city.name }) });
      },
      (err) => setGeo({ state: "error", msg: err.code === err.PERMISSION_DENIED ? t("geo.denied") : t("geo.failed") }),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={detect}
        disabled={geo.state === "busy"}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border bg-surface px-4 text-[15px] font-medium text-ink transition-colors hover:bg-surface-2 disabled:opacity-60"
      >
        <LocateFixed className="h-4 w-4" aria-hidden />
        {geo.state === "busy" ? t("onb.detecting") : t("onb.detect")}
      </button>
      <p aria-live="polite" className={cx("min-h-5 text-center text-[13px]", geo.state === "error" ? "text-danger" : "text-muted")}>
        {geo.msg ?? ""}
      </p>

      <label className="relative block">
        <span className="sr-only">{t("onb.searchCity")}</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("onb.searchCity")}
          className="h-11 w-full rounded-full border border-border bg-surface pl-10 pr-4 text-[15px] text-ink placeholder:text-muted focus:border-primary focus:outline-none"
        />
      </label>

      <div className="max-h-[42dvh] overflow-y-auto rounded-2xl border border-border bg-surface" role="listbox" aria-label={t("set.city")}>
        {empty ? <p className="p-4 text-center text-[14px] text-muted">{t("onb.noResults")}</p> : null}
        {groups.map((g) =>
          g.cities.length ? (
            <div key={g.country} role="group" aria-label={t(`country.${g.country}`)}>
              <div className="sticky top-0 z-10 border-b border-border bg-surface-2/95 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted backdrop-blur">
                {t(`country.${g.country}`)}
              </div>
              {g.cities.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="option"
                  aria-selected={value === c.id}
                  onClick={() => onChange(c)}
                  className={cx(
                    "flex min-h-11 w-full items-center justify-between px-4 text-left text-[15px] transition-colors hover:bg-surface-2",
                    value === c.id && "font-semibold text-primary dark:text-gold-ink",
                  )}
                >
                  {c.name}
                  {value === c.id ? <Check className="h-4 w-4" aria-hidden /> : null}
                </button>
              ))}
            </div>
          ) : null,
        )}
      </div>
    </div>
  );
}
