"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import { usePreferences } from "@/lib/data/hooks";
import { useLocale } from "@/lib/i18n/use-i18n";

/** Applies stored appearance preferences (theme, accent, density) to the document. */
export function AppearanceSync() {
  const { data } = usePreferences();
  const { setTheme } = useTheme();
  const appliedTheme = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!data) return;
    if (appliedTheme.current !== data.theme) {
      appliedTheme.current = data.theme;
      setTheme(data.theme);
    }
    const root = document.documentElement;
    if (data.accent_color === "sage") delete root.dataset.accent;
    else root.dataset.accent = data.accent_color;
    root.dataset.density = data.density;
    try {
      localStorage.setItem("academia-accent", data.accent_color);
    } catch {
      /* storage unavailable */
    }
  }, [data, setTheme]);

  const locale = useLocale();
  React.useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return null;
}
