"use client";

import { useEffect } from "react";
import { usePrefs } from "@/lib/prefs";
import { savePushPrefs, usePushState, verifySubscription } from "@/lib/push-client";

/** Keeps the server's copy of language and city in step with the app's settings. */
export function PushSync() {
  const prefs = usePrefs();
  const state = usePushState();
  useEffect(() => {
    verifySubscription().catch(() => {
      /* offline or server down: try again next time */
    });
  }, []);
  useEffect(() => {
    if (!prefs?.cityId || !state?.token || !state.prefs) return;
    if (state.prefs.lang === prefs.lang && state.prefs.cityId === prefs.cityId) return;
    savePushPrefs({ ...state.prefs, lang: prefs.lang, cityId: prefs.cityId }).catch(() => {
      /* retried on next change or visit to the notification settings */
    });
  }, [prefs?.lang, prefs?.cityId, state?.token, state?.prefs]);
  return null;
}
