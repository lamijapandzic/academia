"use client";

import * as React from "react";
import { useProfile } from "@/lib/data/hooks";
import { isLocale, translate, type Locale, type MessageKey } from "./messages";

/** The interface language from the profile (English until the profile loads). */
export function useLocale(): Locale {
  const profile = useProfile();
  const lang = profile.data?.preferred_language;
  return isLocale(lang) ? lang : "en";
}

export function useT() {
  const locale = useLocale();
  return React.useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale]);
}
