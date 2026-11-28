"use client";

import * as React from "react";

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Global keyboard shortcuts.
 * - `mod+k`, `mod+\` work everywhere.
 * - Sequences such as `g o` and single keys such as `?` are ignored while typing.
 */
export function useHotkeys(bindings: Record<string, () => void>) {
  const ref = React.useRef(bindings);
  React.useEffect(() => {
    ref.current = bindings;
  });

  React.useEffect(() => {
    let pending: string | null = null;
    let timer: number | undefined;

    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();
      if (mod && !e.altKey) {
        const combo = `mod+${key}`;
        const fn = ref.current[combo];
        if (fn) {
          e.preventDefault();
          fn();
        }
        return;
      }
      if (e.altKey || isTypingTarget(e.target)) return;
      if (pending) {
        const fn = ref.current[`${pending} ${key}`];
        pending = null;
        window.clearTimeout(timer);
        if (fn) {
          e.preventDefault();
          fn();
        }
        return;
      }
      if (Object.keys(ref.current).some((k) => k.startsWith(`${key} `))) {
        pending = key;
        timer = window.setTimeout(() => (pending = null), 900);
        return;
      }
      const fn = ref.current[e.key === "?" ? "?" : key];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, []);
}
