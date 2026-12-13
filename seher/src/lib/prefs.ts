"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Lang } from "@/content/types";
import { cityById } from "@/lib/domain/cities";
import type { MessageKey } from "@/lib/i18n/messages";
import { translate } from "@/lib/i18n/format";

export type Theme = "system" | "light" | "dark";

export interface Prefs {
  lang: Lang;
  cityId: string | null;
  name: string;
  theme: Theme;
  onboarded: boolean;
}

export const PREFS_KEY = "seher.prefs.v1";
export const DEFAULT_PREFS: Prefs = { lang: "bs", cityId: null, name: "", theme: "system", onboarded: false };

const listeners = new Set<() => void>();
let cached: Prefs | null = null;

function sanitize(raw: unknown): Prefs {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof Prefs, unknown>>;
  return {
    lang: r.lang === "tr" ? "tr" : "bs",
    cityId: typeof r.cityId === "string" && cityById(r.cityId) ? r.cityId : null,
    name: typeof r.name === "string" ? r.name.slice(0, 40) : "",
    theme: r.theme === "light" || r.theme === "dark" ? r.theme : "system",
    onboarded: r.onboarded === true && typeof r.cityId === "string" && Boolean(cityById(r.cityId)),
  };
}

function read(): Prefs {
  if (cached) return cached;
  try {
    cached = sanitize(JSON.parse(localStorage.getItem(PREFS_KEY) ?? "null"));
  } catch {
    cached = { ...DEFAULT_PREFS };
  }
  return cached;
}

export function applyDocumentPrefs(p: Prefs) {
  const root = document.documentElement;
  root.lang = p.lang;
  const dark = p.theme === "dark" || (p.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  root.dataset.theme = dark ? "dark" : "light";
}

export function setPrefs(patch: Partial<Prefs>) {
  const next = sanitize({ ...read(), ...patch });
  cached = next;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    /* private mode: keep in memory */
  }
  applyDocumentPrefs(next);
  listeners.forEach((l) => l());
}

export function resetPrefs() {
  try {
    localStorage.removeItem(PREFS_KEY);
  } catch {
    /* ignore */
  }
  cached = { ...DEFAULT_PREFS };
  applyDocumentPrefs(cached);
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === PREFS_KEY) {
      cached = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

/** null during server render / before hydration. */
export function usePrefs(): Prefs | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

export function useT() {
  const prefs = usePrefs();
  const lang: Lang = prefs?.lang ?? "bs";
  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang],
  );
  return { t, lang };
}
