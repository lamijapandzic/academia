"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRepository } from "@/lib/data/provider";
import { useEntities } from "@/lib/data/hooks";
import { parseIcs } from "@/lib/domain/calendar";
import type { CalendarSubscription } from "@/lib/domain/types";

/** How often feeds refresh automatically while the calendar is open. */
export const AUTO_REFRESH_MS = 6 * 60 * 60_000;

export function isStale(sub: Pick<CalendarSubscription, "last_synced_at">, now = Date.now()): boolean {
  return !sub.last_synced_at || now - new Date(sub.last_synced_at).getTime() > AUTO_REFRESH_MS;
}

/** Stable, unique per-subscription id for an event (the feed's own UID may repeat across feeds). */
export function subscriptionUid(subscriptionId: string, uid: string | null, index: number): string {
  return `sub:${subscriptionId}:${uid ?? `n${index}`}`.slice(0, 500);
}

/**
 * Fetches a subscribed feed through the server (HTTPS, public addresses only)
 * and replaces that subscription's events with the current feed contents.
 */
export function useSubscriptionSync() {
  const repo = useRepository();
  const qc = useQueryClient();
  const [syncing, setSyncing] = React.useState<Set<string>>(new Set());

  const sync = React.useCallback(
    async (sub: CalendarSubscription, timeZone: string): Promise<{ ok: boolean; count: number; error?: string }> => {
      setSyncing((s) => new Set(s).add(sub.id));
      try {
        const res = await fetch("/api/integrations/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider: "ics", url: sub.url }) });
        const json = (await res.json().catch(() => ({}))) as { ics?: string; error?: string };
        if (!res.ok || !json.ics) throw new Error(json.error ?? "Couldn't load the feed.");
        const parsed = parseIcs(json.ics, timeZone);
        // Read fresh rows (not the cached query) so nothing from a previous refresh is left behind.
        const old = (await repo.list("calendar_events")).filter((e) => e.subscription_id === sub.id).map((e) => e.id);
        await repo.removeMany("calendar_events", old);
        const rows = parsed.events.slice(0, 2000).map((e, i) => ({
          title: e.title,
          kind: sub.kind,
          course_id: sub.course_id,
          location: e.location,
          notes: e.notes,
          start_date: e.start_date,
          end_date: e.end_date,
          start_time: e.start_time,
          end_time: e.end_time,
          all_day: e.all_day,
          recurrence: e.recurrence,
          exdates: e.exdates,
          external_uid: subscriptionUid(sub.id, e.uid, i),
          subscription_id: sub.id,
        }));
        for (let i = 0; i < rows.length; i += 300) await repo.createMany("calendar_events", rows.slice(i, i + 300));
        await repo.update("calendar_subscriptions", sub.id, { last_synced_at: new Date().toISOString(), last_error: null, event_count: rows.length });
        return { ok: true, count: rows.length };
      } catch (e) {
        const error = e instanceof Error ? e.message.slice(0, 300) : "Refresh failed";
        await repo.update("calendar_subscriptions", sub.id, { last_error: error, last_synced_at: new Date().toISOString() }).catch(() => undefined);
        return { ok: false, count: 0, error };
      } finally {
        await qc.invalidateQueries({ queryKey: ["entity"] });
        setSyncing((s) => {
          const n = new Set(s);
          n.delete(sub.id);
          return n;
        });
      }
    },
    [qc, repo],
  );

  return { sync, syncing };
}

/** Refreshes stale feeds once per page load (used by the calendar). */
export function useAutoRefreshSubscriptions(timeZone: string) {
  const subs = useEntities("calendar_subscriptions");
  const { sync } = useSubscriptionSync();
  const started = React.useRef(false);
  React.useEffect(() => {
    if (started.current || !subs.data) return;
    started.current = true;
    const stale = subs.data.filter((s) => isStale(s));
    void (async () => {
      for (const s of stale) await sync(s, timeZone);
    })();
  }, [subs.data, sync, timeZone]);
}
