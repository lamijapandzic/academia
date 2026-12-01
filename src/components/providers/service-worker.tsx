"use client";

import * as React from "react";

/** Registers the offline service worker in production builds. */
export function ServiceWorkerRegistration() {
  React.useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      // Offline support is a progressive enhancement.
    });
  }, []);
  return null;
}

/** Drops cached pages (used on sign-out so the next person on the device starts clean). */
export async function clearOfflinePages() {
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: "clear-pages" });
    if ("caches" in window) await caches.delete("academia-pages-v1");
  } catch {
    // Nothing cached.
  }
}

export function useOnline(): boolean {
  return React.useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}
