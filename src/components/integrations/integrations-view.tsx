"use client";

import * as React from "react";
import { toast } from "sonner";
import { CalendarDays, Cloud, Download, GraduationCap, KeyRound, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { useRepository } from "@/lib/data/provider";
import { localDue, type LmsAssignment } from "@/lib/domain/ecosystem";
import { formatDate } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";

/** Tag that marks a task as imported from an LMS, so re-imports skip it. */
const lmsTag = (a: LmsAssignment) => a.externalId.slice(0, 40);

export function IntegrationsView() {
  return (
    <div className="grid gap-6">
      <PageHeader title="Integrations" description="Bring deadlines in from your university's systems. Every import is reviewed before anything is saved, and access tokens are used once and never stored." />
      <Tabs defaultValue="canvas">
        <TabsList>
          <TabsTrigger value="canvas">Canvas</TabsTrigger>
          <TabsTrigger value="moodle">Moodle</TabsTrigger>
          <TabsTrigger value="calendar">Calendar feeds</TabsTrigger>
          <TabsTrigger value="cloud">Google &amp; Microsoft</TabsTrigger>
        </TabsList>
        <TabsContent value="canvas" className="pt-4">
          <LmsImport key="canvas" provider="canvas" />
        </TabsContent>
        <TabsContent value="moodle" className="pt-4">
          <LmsImport key="moodle" provider="moodle" />
        </TabsContent>
        <TabsContent value="calendar" className="pt-4">
          <section className="grid gap-2 rounded-lg border border-border bg-surface p-4 text-[13px]">
            <h2 className="flex items-center gap-2 text-[14.5px] font-medium">
              <CalendarDays className="size-4" /> Calendar feeds (.ics)
            </h2>
            <p className="text-muted-foreground">Import from an .ics file or a feed URL (Google Calendar, Outlook, your university timetable) in the Calendar. Imports are one-time: the URL isn&apos;t stored, so re-import to pick up changes.</p>
            <Button asChild variant="secondary" className="w-fit">
              <a href="/calendar?import=ics">Open calendar import</a>
            </Button>
          </section>
        </TabsContent>
        <TabsContent value="cloud" className="pt-4">
          <section className="grid gap-3 sm:grid-cols-2">
            {[
              { name: "Google Calendar & Drive", why: "Two-way sync needs an OAuth app registered by whoever runs this server." },
              { name: "Microsoft Outlook & OneDrive", why: "Two-way sync needs an Azure app registration by whoever runs this server." },
            ].map((x) => (
              <div key={x.name} className="grid gap-2 rounded-lg border border-border bg-surface p-4 text-[13px]">
                <p className="flex items-center gap-2 font-medium">
                  <Cloud className="size-4" /> {x.name}
                  <Badge variant="outline" className="ml-auto">
                    Not configured
                  </Badge>
                </p>
                <p className="text-muted-foreground">{x.why} Until then, export an .ics feed from the service and import it in the Calendar, and upload files to the Library.</p>
              </div>
            ))}
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function LmsImport({ provider }: { provider: "canvas" | "moodle" }) {
  const ws = useWorkspace();
  const repo = useRepository();
  const tasks = useEntities("tasks");
  const m = useEntityMutations("tasks");
  const [baseUrl, setBaseUrl] = React.useState("");
  const [token, setToken] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [items, setItems] = React.useState<LmsAssignment[] | null>(null);
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const label = provider === "canvas" ? "Canvas" : "Moodle";
  const tz = ws.profile?.timezone ?? "UTC";
  const imported = new Set((tasks.data ?? []).flatMap((t) => t.tags));
  const courseFor = (name: string) => {
    const n = name.toLowerCase();
    return ws.courses.find((c) => n.includes(c.name.toLowerCase()) || (c.code && n.includes(c.code.toLowerCase())))?.id ?? null;
  };

  const load = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/integrations/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider, baseUrl, token }) });
      const json = (await res.json().catch(() => ({}))) as { items?: LmsAssignment[]; error?: string };
      if (!res.ok || !json.items) {
        toast.error(json.error ?? `Couldn't reach ${label}.`);
        return;
      }
      setToken("");
      setItems(json.items);
      setSelected(new Set(json.items.filter((a) => !imported.has(lmsTag(a)) && a.dueAt && localDue(a.dueAt, tz).date! >= ws.clock.date).map((a) => a.externalId)));
    } catch {
      toast.error(`Couldn't reach ${label}.`);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const chosen = (items ?? []).filter((a) => selected.has(a.externalId));
    await m.createMany.mutateAsync(
      chosen.map((a) => {
        const due = localDue(a.dueAt, tz);
        return {
          title: a.title.slice(0, 200),
          course_id: courseFor(a.courseName),
          due_date: due.date,
          due_time: due.time,
          description: `Imported from ${label} — ${a.courseName}${a.points ? ` · ${a.points} points` : ""}`,
          submission_url: a.url && /^https:\/\//.test(a.url) ? a.url : null,
          tags: [lmsTag(a), provider],
        };
      }),
    );
    toast.success(`Added ${chosen.length} task${chosen.length === 1 ? "" : "s"}`);
    void repo.logAuditEvent("integration.imported", { provider, count: chosen.length });
    setItems(null);
  };

  return (
    <div className="grid gap-4">
      <form
        className="grid gap-4 rounded-lg border border-border bg-surface p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        <h2 className="flex items-center gap-2 text-[14.5px] font-medium">
          <GraduationCap className="size-4" /> Import assignments from {label}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${provider}-url`} label={`${label} address`} hint={provider === "canvas" ? "e.g. https://canvas.your-university.edu" : "e.g. https://moodle.your-university.edu"}>
            <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} required inputMode="url" placeholder="https://…" />
          </Field>
          <Field
            id={`${provider}-token`}
            label={provider === "canvas" ? "Access token" : "Web service token"}
            hint={provider === "canvas" ? "Account → Settings → New access token" : "Preferences → Security keys (if your university enables web services)"}
          >
            <Input value={token} onChange={(e) => setToken(e.target.value)} required type="password" autoComplete="off" minLength={8} />
          </Field>
        </div>
        <p className="flex items-start gap-2 text-[12px] text-muted-foreground">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" /> The token is sent once to this app&apos;s server, used to read your courses and assignments over HTTPS, then discarded. It is never saved, logged or shared. Revoke it in {label} afterwards if you like.
        </p>
        <Button type="submit" className="w-fit" disabled={busy || !baseUrl || !token}>
          <KeyRound /> {busy ? "Loading…" : "Load assignments"}
        </Button>
      </form>
      {items ? (
        <section aria-label="Assignments found" className="grid gap-3 rounded-lg border border-border bg-surface p-4">
          <p className="text-[13px] text-muted-foreground">
            {items.length} assignment{items.length === 1 ? "" : "s"} found. Past and already-imported ones aren&apos;t selected.
          </p>
          <ul className="max-h-[50vh] divide-y divide-border overflow-y-auto rounded-md border border-border">
            {items.map((a) => {
              const due = localDue(a.dueAt, tz);
              const dup = imported.has(lmsTag(a));
              return (
                <li key={a.externalId} className="flex items-start gap-3 px-3 py-2">
                  <Checkbox
                    id={`lms-${a.externalId}`}
                    checked={selected.has(a.externalId)}
                    onCheckedChange={(v) =>
                      setSelected((s) => {
                        const n = new Set(s);
                        if (v === true) n.add(a.externalId);
                        else n.delete(a.externalId);
                        return n;
                      })
                    }
                    className="mt-0.5"
                  />
                  <label htmlFor={`lms-${a.externalId}`} className="grid min-w-0 flex-1 gap-0.5 text-[13px]">
                    <span className="flex items-center gap-2 font-medium">
                      <span className="truncate">{a.title}</span>
                      {dup ? <Badge variant="warning">Already imported</Badge> : null}
                    </span>
                    <span className="text-[12px] text-muted-foreground">
                      {a.courseName} · {due.date ? `${formatDate(due.date)} ${due.time ?? ""}` : "No due date"}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="flex gap-2">
            <Button onClick={() => void save()} disabled={!selected.size || m.createMany.isPending}>
              <Download /> Add {selected.size} as task{selected.size === 1 ? "" : "s"}
            </Button>
            <Button variant="secondary" onClick={() => setItems(null)}>
              Discard
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
