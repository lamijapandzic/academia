"use client";

import * as React from "react";

type Katex = typeof import("katex").default;
let loaded: Katex | null = null;
let loading: Promise<Katex> | null = null;

function load(): Promise<Katex> {
  loading ??= import("katex").then((m) => (loaded = m.default));
  return loading;
}

/**
 * KaTeX is ~75 KB gzipped, so it is loaded on first use instead of shipping
 * with every page. Returns null until it is ready; callers show the raw LaTeX.
 */
export function useKatex(): Katex | null {
  const [katex, setKatex] = React.useState<Katex | null>(loaded);
  React.useEffect(() => {
    if (katex) return;
    let live = true;
    void load().then((k) => {
      if (live) setKatex(() => k);
    });
    return () => {
      live = false;
    };
  }, [katex]);
  return katex;
}
