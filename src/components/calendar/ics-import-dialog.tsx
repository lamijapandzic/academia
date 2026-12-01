"use client";

import * as React from "react";
import { FileUp, Link2, Repeat } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { useRepository } from "@/lib/data/provider";
import { parseIcs, type ParsedIcsEvent } from "@/lib/domain/calendar";
import { formatDate } from "@/lib/format";

const MAX_BYTES = 2 * 1024 * 1024;

/**
 * Imports events from an .ics file. Parsing happens in the browser; nothing
 * is saved until the student reviews the list and confirms.
 */
export function IcsImportDialog({ open, onOpenChange, timeZone }: { open: boolean; onOpenChange: (o: boolean) => void; timeZone: string }) {
  const existing = useEntities("calendar_events");
  const m = useEntityMutations("calendar_events");
  const repo = useRepository();
  const [parsed, setParsed] = React.useState<{ events: ParsedIcsEvent[]; skipped: number; errors: string[]; fileName: string } | null>(null);
  const [selected, setSelected] = React.useState<Set<number>>(new Set());
  const input = React.useRef<HTMLInputElement>(null);

  const isDuplicate = (e: ParsedIcsEvent) =>
    (existing.data ?? []).some((x) => (e.uid && x.external_uid === e.uid) || (x.title === e.title && x.start_date === e.start_date && x.start_time === e.start_time));

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_BYTES) {
      toast.error("That file is larger than 2 MB.");
      return;
    }
    load(await file.text(), file.name);
  };

  const load = (text: string, name: string) => {
    const result = parseIcs(text, timeZone);
    setParsed({ ...result, fileName: name });
    setSelected(new Set(result.events.map((e, i) => (isDuplicate(e) ? -1 : i)).filter((i) => i >= 0)));
  };

  const [feedUrl, setFeedUrl] = React.useState("");
  const [fetching, setFetching] = React.useState(false);
  const onUrl = async () => {
    setFetching(true);
    try {
      const res = await fetch("/api/integrations/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider: "ics", url: feedUrl }) });
      const json = (await res.json().catch(() => ({}))) as { ics?: string; error?: string };
      if (!res.ok || !json.ics) toast.error(json.error ?? "Couldn't load that calendar.");
      else load(json.ics, new URL(feedUrl.replace(/^webcal:/i, "https:")).hostname);
    } catch {
      toast.error("Couldn't load that calendar.");
    } finally {
      setFetching(false);
    }
  };

  const reset = () => {
    setParsed(null);
    setSelected(new Set());
    if (input.current) input.current.value = "";
  };

  const confirm = async () => {
    if (!parsed) return;
    const chosen = parsed.events.filter((_, i) => selected.has(i));
    await m.createMany.mutateAsync(
      chosen.map((e) => ({
        title: e.title,
        kind: "personal",
        location: e.location,
        notes: e.notes,
        start_date: e.start_date,
        end_date: e.end_date,
        start_time: e.start_time,
        end_time: e.end_time,
        all_day: e.all_day,
        recurrence: e.recurrence,
        exdates: e.exdates,
        external_uid: e.uid && !(existing.data ?? []).some((x) => x.external_uid === e.uid) ? e.uid.slice(0, 500) : null,
      })),
    );
    void repo.logAuditEvent("data.imported", { kind: "calendar", count: chosen.length });
    toast.success(`Imported ${chosen.length} event${chosen.length === 1 ? "" : "s"}`);
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Import from a calendar file</DialogTitle>
          <DialogDescription>Choose an .ics file exported from Google Calendar, Outlook, Apple Calendar or your university. You&apos;ll review every event before anything is saved.</DialogDescription>
        </DialogHeader>

        {!parsed ? (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border-strong px-6 py-10 text-center transition-colors hover:bg-surface-2"
          >
            <FileUp className="size-5 text-muted-foreground" />
            <span className="text-[13.5px] font-medium">Choose an .ics file</span>
            <span className="text-[12px] text-muted-foreground">Processed in your browser · up to 2 MB</span>
          </button>
        ) : null}
        {!parsed ? (
          <form
            className="grid gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (feedUrl.trim()) void onUrl();
            }}
          >
            <label htmlFor="ics-url" className="text-[12.5px] font-medium">
              Or load a calendar feed URL
            </label>
            <div className="flex gap-2">
              <Input id="ics-url" value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} placeholder="https://… or webcal://…" className="h-8 text-[13px]" inputMode="url" />
              <Button type="submit" size="sm" variant="secondary" disabled={!feedUrl.trim() || fetching}>
                <Link2 /> {fetching ? "Loading…" : "Load"}
              </Button>
            </div>
            <span className="text-[11.5px] text-muted-foreground">Fetched once by the Academia server over HTTPS (public addresses only). The link isn&apos;t stored, so this is a one-time import, not a live subscription.</span>
          </form>
        ) : parsed.errors.length && parsed.events.length === 0 ? (
          <div className="grid gap-3">
            <p role="alert" className="rounded-md border border-danger/25 bg-danger/8 px-3 py-2 text-[13px] text-danger">
              {parsed.errors.join(" ")}
            </p>
            <Button variant="secondary" onClick={reset} className="w-fit">
              Choose another file
            </Button>
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="flex items-center justify-between text-[12.5px] text-muted-foreground">
              <span>
                {parsed.fileName} · {parsed.events.length} event{parsed.events.length === 1 ? "" : "s"}
                {parsed.skipped ? ` · ${parsed.skipped} unsupported item${parsed.skipped === 1 ? "" : "s"} skipped` : ""}
              </span>
              <button type="button" className="hover:text-foreground" onClick={() => setSelected(selected.size === parsed.events.length ? new Set() : new Set(parsed.events.map((_, i) => i)))}>
                {selected.size === parsed.events.length ? "Select none" : "Select all"}
              </button>
            </div>
            <ul className="max-h-[45vh] divide-y divide-border overflow-y-auto rounded-lg border border-border scrollbar-thin">
              {parsed.events.map((e, i) => {
                const dup = isDuplicate(e);
                return (
                  <li key={i} className="flex items-start gap-3 px-3 py-2.5">
                    <Checkbox
                      id={`ics-${i}`}
                      checked={selected.has(i)}
                      onCheckedChange={(v) => {
                        const next = new Set(selected);
                        if (v === true) next.add(i);
                        else next.delete(i);
                        setSelected(next);
                      }}
                      className="mt-0.5"
                    />
                    <label htmlFor={`ics-${i}`} className="grid min-w-0 flex-1 gap-0.5">
                      <span className="flex items-center gap-2 text-[13px] font-medium">
                        <span className="truncate">{e.title}</span>
                        {e.recurrence ? <Repeat className="size-3 shrink-0 text-muted-foreground" aria-label="Recurring" /> : null}
                        {dup ? <Badge variant="warning">Already in calendar</Badge> : null}
                      </span>
                      <span className="text-[12px] text-muted-foreground">
                        {formatDate(e.start_date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}
                        {e.all_day ? (e.end_date !== e.start_date ? ` – ${formatDate(e.end_date, { day: "numeric", month: "short" })}` : " · all day") : ` · ${e.start_time}–${e.end_time}`}
                        {e.location ? ` · ${e.location}` : ""}
                      </span>
                      {e.warnings.map((w) => (
                        <span key={w} className="text-[11.5px] text-warning">
                          {w}
                        </span>
                      ))}
                    </label>
                  </li>
                );
              })}
            </ul>
            <p className="text-[11.5px] text-muted-foreground">Imported events are added as personal events; you can assign a course and type afterwards.</p>
          </div>
        )}
        <input ref={input} type="file" accept=".ics,text/calendar" className="sr-only" tabIndex={-1} aria-label="Calendar file" onChange={(e) => void onFile(e.target.files?.[0])} />
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {parsed?.events.length ? (
            <Button onClick={() => void confirm()} disabled={selected.size === 0 || m.createMany.isPending}>
              Import {selected.size} event{selected.size === 1 ? "" : "s"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
