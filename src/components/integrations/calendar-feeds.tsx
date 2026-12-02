"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle, CalendarDays, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { useSubscriptionSync } from "@/lib/calendar/use-subscriptions";
import { formatRelative } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";

/** Subscribed calendar feeds: stored URL, refreshed automatically every few hours while the calendar is open. */
export function CalendarFeeds() {
  const ws = useWorkspace();
  const subs = useEntities("calendar_subscriptions");
  const m = useEntityMutations("calendar_subscriptions", { removed: "Calendar removed" });
  const { sync, syncing } = useSubscriptionSync();
  const tz = ws.profile?.timezone ?? "UTC";
  const [name, setName] = React.useState("");
  const [url, setUrl] = React.useState("");
  const [course, setCourse] = React.useState("none");
  const [busy, setBusy] = React.useState(false);

  const refresh = async (id: string) => {
    const sub = subs.data?.find((s) => s.id === id);
    if (!sub) return;
    const r = await sync(sub, tz);
    if (r.ok) toast.success(`${sub.name}: ${r.count} event${r.count === 1 ? "" : "s"}`);
    else toast.error(`${sub.name}: ${r.error}`);
  };

  return (
    <div className="grid gap-4">
      <form
        className="grid gap-3 rounded-lg border border-border bg-surface p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const sub = await m.create.mutateAsync({ name: name.trim() || "Calendar", url, course_id: course === "none" ? null : course, kind: course === "none" ? "personal" : "lecture" });
            setName("");
            setUrl("");
            const r = await sync(sub, tz);
            if (r.ok) toast.success(`Subscribed — ${r.count} event${r.count === 1 ? "" : "s"} added`);
            else toast.error(r.error ?? "Couldn't load the feed");
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2 className="flex items-center gap-2 text-[14.5px] font-medium">
          <CalendarDays className="size-4" /> Subscribe to a calendar feed
        </h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
          <Field id="feed-name" label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="e.g. University calendar" />
          </Field>
          <Field id="feed-url" label="Feed URL" hint="https:// or webcal:// — e.g. Google Calendar's “secret address in iCal format” or Outlook's ICS link">
            <Input value={url} onChange={(e) => setUrl(e.target.value)} required inputMode="url" placeholder="webcal://…" />
          </Field>
        </div>
        <Field id="feed-course" label="Course" optional>
          <Select value={course} onValueChange={setCourse}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Not tied to a course</SelectItem>
              {ws.courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <p className="text-[12px] text-muted-foreground">
          The link is saved in your workspace (private links work like a password — only you can read it) and the feed is refreshed every 6 hours while the calendar is open, or when you press Refresh. Events from a feed are replaced on each refresh, so edit them in the original calendar.
        </p>
        <Button type="submit" className="w-fit" disabled={busy || !url.trim()}>
          {busy ? "Subscribing…" : "Subscribe"}
        </Button>
      </form>

      {(subs.data ?? []).length ? (
        <ul className="grid gap-2" aria-label="Subscribed calendars">
          {subs.data!.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-[13px]">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.name}</p>
                <p className="truncate text-[12px] text-muted-foreground">
                  {s.event_count} events · {s.last_synced_at ? `refreshed ${formatRelative(s.last_synced_at)}` : "not refreshed yet"}
                </p>
                {s.last_error ? (
                  <p className="flex items-center gap-1 text-[12px] text-warning">
                    <AlertTriangle className="size-3" aria-hidden /> {s.last_error}
                  </p>
                ) : null}
              </div>
              <Button variant="secondary" size="sm" onClick={() => void refresh(s.id)} disabled={syncing.has(s.id)}>
                <RefreshCw className={syncing.has(s.id) ? "animate-spin motion-reduce:animate-none" : ""} /> {syncing.has(s.id) ? "Refreshing…" : "Refresh"}
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Remove ${s.name} and its events`} onClick={() => m.remove.mutate(s.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="text-[12.5px] text-muted-foreground">
        Prefer a one-time copy? Use{" "}
        <a href="/calendar?import=ics" className="text-foreground underline underline-offset-2">
          Calendar → Import
        </a>{" "}
        with a file or link.
      </p>
    </div>
  );
}
