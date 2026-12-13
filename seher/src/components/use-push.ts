"use client";

import { useCallback, useEffect, useState } from "react";
import type { NotificationPrefs } from "@/lib/domain/notification-prefs";
import { usePrefs } from "@/lib/prefs";
import {
  detectSupport,
  effectivePrefs,
  fetchServerConfig,
  savePushPrefs,
  usePushState,
  type PushSupport,
} from "@/lib/push-client";

let configPromise: Promise<{ enabled: boolean; publicKey: string | null }> | null = null;

function serverConfig() {
  configPromise ??= fetchServerConfig().catch(() => {
    configPromise = null;
    return { enabled: false, publicKey: null };
  });
  return configPromise;
}

export type SaveState = "idle" | "saving" | "saved" | "error";

/** Everything a notification control needs: support, server availability, prefs and a saver. */
export function usePush() {
  const prefs = usePrefs();
  const state = usePushState();
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [server, setServer] = useState<boolean | null>(null);
  const [save, setSave] = useState<SaveState>("idle");

  useEffect(() => {
    setSupport(detectSupport());
    let live = true;
    serverConfig().then((c) => live && setServer(c.enabled));
    return () => {
      live = false;
    };
  }, []);

  const current = prefs && state && prefs.cityId ? effectivePrefs(state, prefs.lang, prefs.cityId) : null;

  const update = useCallback(async (next: NotificationPrefs) => {
    setSave("saving");
    try {
      await savePushPrefs(next);
      setSave("saved");
      setTimeout(() => setSave((s) => (s === "saved" ? "idle" : s)), 1800);
    } catch {
      setSave("error");
    }
  }, []);

  return { prefs: current, enabled: Boolean(state?.token), support, server, save, update };
}
