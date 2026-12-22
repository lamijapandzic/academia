"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { DuaEntry } from "@/content/duas";
import { HADITHS, type Hadith } from "@/content/hadiths";
import { effectiveStatus, reviewKey, visibleStatus, type ContentKind } from "@/content/review";
import type { Verification, VerificationStatus } from "@/content/types";
import { VERIFIED_DATES, type VerifiedDate } from "@/lib/domain/events";

/**
 * Review state from the server: which content keys a reviewer has published
 * (with the checksum of the exact text approved) and which event dates were
 * officially confirmed. Cached on the device so it holds offline.
 * Without a server (or before the first fetch) nothing is treated as published.
 */
export interface ContentStatus {
  published: Record<string, string>;
  dates: VerifiedDate[];
  fetchedAt: string | null;
}

const KEY = "seher.content.v1";
const EMPTY: ContentStatus = { published: {}, dates: VERIFIED_DATES, fetchedAt: null };
const listeners = new Set<() => void>();
let cached: ContentStatus | null = null;
let fetching = false;

function sanitize(raw: unknown): ContentStatus {
  if (!raw || typeof raw !== "object") return EMPTY;
  const r = raw as Partial<ContentStatus>;
  const published: Record<string, string> = {};
  if (r.published && typeof r.published === "object") {
    for (const [k, v] of Object.entries(r.published)) if (typeof v === "string" && /^[a-z_]+:[a-z0-9-]+$/.test(k)) published[k] = v;
  }
  const dates = Array.isArray(r.dates)
    ? r.dates.filter(
        (d): d is VerifiedDate =>
          !!d && typeof d === "object" && /^\d{4}-\d{2}-\d{2}$/.test(String(d.date)) && (d.status === "announced" || d.status === "confirmed") && typeof d.authorityRef === "string",
      )
    : [];
  return { published, dates, fetchedAt: typeof r.fetchedAt === "string" ? r.fetchedAt : null };
}

function read(): ContentStatus {
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(KEY);
    cached = raw ? sanitize(JSON.parse(raw)) : EMPTY;
  } catch {
    cached = EMPTY;
  }
  refresh();
  return cached;
}

function refresh() {
  if (fetching || typeof window === "undefined") return;
  const last = cached?.fetchedAt ? Date.parse(cached.fetchedAt) : 0;
  if (Date.now() - last < 5 * 60 * 1000) return;
  fetching = true;
  fetch("/api/content/status")
    // Always consume or cancel the body, so a failed request does not keep the connection open.
    .then((r) => (r.ok ? r.json() : r.body?.cancel().then(() => null) ?? null))
    .then((data) => {
      if (!data) return;
      const next = sanitize({ ...data, fetchedAt: new Date().toISOString() });
      cached = next;
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        /* private mode */
      }
      listeners.forEach((l) => l());
    })
    .catch(() => undefined)
    .finally(() => {
      fetching = false;
    });
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

const serverSnapshot = () => EMPTY;

export function useContentStatus(): ContentStatus {
  return useSyncExternalStore(subscribe, read, serverSnapshot);
}

/** Officially recorded event dates (falls back to the built-in list). */
export function useOverrides(): VerifiedDate[] {
  return useContentStatus().dates;
}

/** Review state resolved against the server's published list (exact text match). */
export function useReview() {
  const { published } = useContentStatus();
  return useMemo(() => {
    const status = (kind: ContentKind, id: string, item: { verification: Verification }): VerificationStatus =>
      effectiveStatus(published, reviewKey(kind, id), item, item.verification.status);
    return {
      status,
      visible: (kind: ContentKind, id: string, item: { verification: Verification }) => visibleStatus(status(kind, id, item)),
    };
  }, [published]);
}

export function useVisibleHadiths(): Hadith[] {
  const review = useReview();
  return useMemo(() => HADITHS.filter((h) => review.visible("hadith", h.id, h)), [review]);
}

/** The reviewed duas of `list` (the core set or the full library). */
export function useVisibleDuas(list: DuaEntry[]): DuaEntry[] {
  const review = useReview();
  return useMemo(() => list.filter((d) => review.visible("dua", d.id, d)), [list, review]);
}
