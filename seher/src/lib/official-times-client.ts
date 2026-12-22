"use client";

/**
 * Keeps the official prayer timetable of the selected city on the device
 * (localStorage), so the vaktija works offline, and refreshes it from
 * /api/vakat: on start, when the app comes back to the foreground or online,
 * and every 30 minutes while open. Changes at the source (corrections, the next
 * year's table) reach the device without any action from the user.
 */
import { useEffect, useSyncExternalStore } from "react";
import type { City } from "@/lib/domain/cities";
import { officialTimesSchema, pruneDays, type OfficialTimes } from "@/lib/domain/official-times";
import { addDays, wallClock } from "@/lib/domain/time";

export type OfficialStatus = "loading" | "ok" | "offline" | "unavailable";

interface Entry {
  official: OfficialTimes | null;
  status: OfficialStatus;
  /** When this device last got an answer from the server (ms). */
  checkedAt: number;
}

const KEY = (cityId: string) => `seher.vakat.v1.${cityId}`;
const RECHECK_MS = 3 * 60 * 60 * 1000;
const POLL_MS = 30 * 60 * 1000;
const AHEAD_DAYS = 14;

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
const inflight = new Set<string>();

function emit() {
  for (const l of listeners) l();
}

function readStored(cityId: string): Entry {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY(cityId)) ?? "null") as { official?: unknown; checkedAt?: unknown } | null;
    const parsed = officialTimesSchema.safeParse(raw?.official);
    if (parsed.success) return { official: parsed.data, status: "ok", checkedAt: typeof raw?.checkedAt === "number" ? raw.checkedAt : 0 };
  } catch {
    // Corrupt or unavailable storage: start empty.
  }
  return { official: null, status: "loading", checkedAt: 0 };
}

function entry(cityId: string): Entry {
  let e = entries.get(cityId);
  if (!e) {
    e = readStored(cityId);
    entries.set(cityId, e);
  }
  return e;
}

function set(cityId: string, e: Entry) {
  entries.set(cityId, e);
  if (e.official) {
    try {
      localStorage.setItem(KEY(cityId), JSON.stringify({ official: e.official, checkedAt: e.checkedAt }));
    } catch {
      // Storage full or blocked: keep it in memory.
    }
  }
  emit();
}

function needsRefresh(city: City, e: Entry, now: Date): boolean {
  if (!e.official) return true;
  if (now.getTime() - e.checkedAt > RECHECK_MS) return true;
  const today = wallClock(now, city.timeZone).date;
  return !e.official.days[today] || !e.official.days[addDays(today, AHEAD_DAYS)];
}

export async function refreshOfficial(city: City, force = false): Promise<void> {
  const now = new Date();
  const current = entry(city.id);
  if (inflight.has(city.id) || (!force && !needsRefresh(city, current, now))) return;
  inflight.add(city.id);
  try {
    const res = await fetch(`/api/vakat?city=${encodeURIComponent(city.id)}`);
    if (!res.ok) {
      await res.body?.cancel();
      set(city.id, { ...current, status: current.official ? "ok" : "unavailable" });
      return;
    }
    const parsed = officialTimesSchema.safeParse(await res.json());
    if (!parsed.success || parsed.data.provider !== city.official.provider || parsed.data.locationId !== city.official.id) {
      set(city.id, { ...current, status: current.official ? "ok" : "unavailable" });
      return;
    }
    const from = addDays(wallClock(now, city.timeZone).date, -7);
    // New values replace old ones day by day; days the answer lacks are kept.
    const days = pruneDays({ ...(current.official?.days ?? {}), ...parsed.data.days }, from);
    set(city.id, { official: { ...parsed.data, days }, status: "ok", checkedAt: now.getTime() });
  } catch {
    set(city.id, { ...current, status: current.official ? "ok" : "offline" });
  } finally {
    inflight.delete(city.id);
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const SERVER: Entry = { official: null, status: "loading", checkedAt: 0 };

/** The official timetable of a city as stored on this device, refreshed in the background. */
export function useOfficial(city: City | null): Entry {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (city ? entry(city.id) : SERVER),
    () => SERVER,
  );
  useEffect(() => {
    if (!city) return;
    void refreshOfficial(city);
    const again = () => {
      if (document.visibilityState === "visible") void refreshOfficial(city);
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("online", again);
    const timer = window.setInterval(again, POLL_MS);
    return () => {
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("online", again);
      window.clearInterval(timer);
    };
  }, [city]);
  return snapshot;
}
