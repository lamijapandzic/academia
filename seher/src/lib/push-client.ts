"use client";

import { useSyncExternalStore } from "react";
import { defaultNotificationPrefs, notificationPrefsSchema, type NotificationPrefs } from "@/lib/domain/notification-prefs";

/**
 * Client side of Web Push. Notification preferences are kept locally at all
 * times; when the device is registered they are mirrored to the server, which
 * does all scheduling (reminders arrive even while the app is closed).
 */

export interface PushState {
  token: string | null;
  prefs: NotificationPrefs | null;
  /** Endpoint last registered with the server, to notice browser-side rotation. */
  endpoint: string | null;
}

export type PushSupport = "ok" | "unsupported" | "ios-not-installed" | "dev";

const KEY = "seher.push.v1";
const listeners = new Set<() => void>();
let cached: PushState | null = null;
const EMPTY: PushState = { token: null, prefs: null, endpoint: null };

function read(): PushState {
  if (cached) return cached;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<PushState> | null;
    const parsed = notificationPrefsSchema.safeParse(raw?.prefs);
    cached = {
      token: typeof raw?.token === "string" && /^[A-Za-z0-9_-]{43}$/.test(raw.token) ? raw.token : null,
      prefs: parsed.success ? parsed.data : null,
      endpoint: typeof raw?.endpoint === "string" ? raw.endpoint : null,
    };
  } catch {
    cached = { ...EMPTY };
  }
  return cached;
}

function write(next: PushState) {
  cached = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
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

export function usePushState(): PushState | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

/** Local prefs, or defaults for the user's language and city. */
export function effectivePrefs(state: PushState, lang: "bs" | "tr", cityId: string): NotificationPrefs {
  return { ...(state.prefs ?? defaultNotificationPrefs(lang, cityId)), lang, cityId };
}

export function detectSupport(): PushSupport {
  if (process.env.NODE_ENV !== "production") return "dev";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return ios && !standalone ? "ios-not-installed" : "unsupported";
  }
  return "ok";
}

export async function fetchServerConfig(): Promise<{ enabled: boolean; publicKey: string | null }> {
  const res = await fetch("/api/push/config", { cache: "no-store" });
  if (!res.ok) {
    await res.body?.cancel();
    return { enabled: false, publicKey: null };
  }
  return res.json();
}

function base64UrlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function authHeaders(token: string | null): HeadersInit {
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

export class PushError extends Error {
  constructor(public code: "denied" | "unavailable" | "unsupported" | "server") {
    super(code);
  }
}

/** Ask permission, subscribe with the server's VAPID key and register the device. */
export async function enablePush(prefs: NotificationPrefs): Promise<void> {
  const config = await fetchServerConfig();
  if (!config.enabled || !config.publicKey) throw new PushError("unavailable");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new PushError("denied");
  const reg = await navigator.serviceWorker.ready;
  const key = base64UrlToBytes(config.publicKey);
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with a different server key cannot be reused.
  if (sub && sub.options.applicationServerKey) {
    const old = new Uint8Array(sub.options.applicationServerKey);
    if (old.length !== key.length || old.some((b, i) => b !== key[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const state = read();
  const res = await fetch("/api/push/register", {
    method: "POST",
    headers: authHeaders(state.token),
    body: JSON.stringify({ subscription: sub.toJSON(), prefs }),
  });
  if (res.status === 401 && state.token) {
    // Device was removed on the server: register afresh.
    write({ ...state, token: null });
    return enablePush(prefs);
  }
  if (!res.ok) throw new PushError("server");
  const data = (await res.json()) as { token?: string };
  write({ token: data.token ?? state.token, prefs, endpoint: sub.endpoint });
}

/**
 * Browsers may drop or rotate a subscription (pushsubscriptionchange). The
 * worker cannot reach the device token, so the app re-registers on next open.
 */
export async function verifySubscription(): Promise<void> {
  const state = read();
  if (!state.token || !state.prefs || detectSupport() !== "ok" || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub || sub.endpoint !== state.endpoint) await enablePush(state.prefs);
}

export async function disablePush(): Promise<void> {
  const state = read();
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    await sub?.unsubscribe();
  } catch {
    /* already gone */
  }
  if (state.token) {
    await fetch("/api/push/register", { method: "DELETE", headers: authHeaders(state.token) }).catch(() => undefined);
  }
  write({ token: null, prefs: state.prefs, endpoint: null });
}

/** Save prefs locally and, if registered, on the server (which re-plans reminders). */
export async function savePushPrefs(prefs: NotificationPrefs): Promise<void> {
  const state = read();
  write({ ...state, prefs });
  if (!state.token) return;
  const res = await fetch("/api/push/prefs", { method: "PUT", headers: authHeaders(state.token), body: JSON.stringify({ prefs }) });
  if (res.status === 401) {
    write({ token: null, prefs, endpoint: null });
    throw new PushError("server");
  }
  if (!res.ok) throw new PushError("server");
}

export async function sendTestPush(): Promise<boolean> {
  const { token } = read();
  if (!token) return false;
  const res = await fetch("/api/push/test", { method: "POST", headers: authHeaders(token) });
  if (!res.ok) {
    await res.body?.cancel();
    return false;
  }
  return ((await res.json()) as { sent: boolean }).sent;
}

export interface StatusJob {
  category: string;
  send_at: string;
  state: "pending" | "sending" | "sent" | "failed";
  title: string | null;
}

export async function fetchPushStatus(): Promise<{ jobs: StatusJob[]; activeSubscriptions: number } | null> {
  const { token } = read();
  if (!token) return null;
  const res = await fetch("/api/push/status", { headers: authHeaders(token), cache: "no-store" });
  if (res.status === 401) {
    write({ ...read(), token: null });
    return null;
  }
  if (!res.ok) {
    await res.body?.cancel();
    return null;
  }
  return res.json();
}
