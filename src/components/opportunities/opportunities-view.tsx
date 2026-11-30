"use client";

import * as React from "react";
import { Briefcase, CalendarClock, ExternalLink, MoreHorizontal, Pencil, Plus, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { checklistProgress, OPPORTUNITY_COLUMNS, urgentOpportunities } from "@/lib/domain/ecosystem";
import { daysBetween } from "@/lib/domain/time";
import type { Opportunity } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

const KIND_LABEL: Record<Opportunity["kind"], string> = { scholarship: "Scholarship", internship: "Internship", exchange: "Exchange", job: "Job", research: "Research", competition: "Competition", conference: "Conference", other: "Other" };
const ACTIVE: Opportunity["status"][] = ["saved", "preparing", "applied", "interview", "offer"];

export function OpportunitiesView() {
  const ws = useWorkspace();
  const list = useEntities("opportunities");
  const m = useEntityMutations("opportunities", { removed: "Removed" });
  const [editing, setEditing] = React.useState<Opportunity | "new" | null>(null);
  const [showClosed, setShowClosed] = React.useState(false);
  const all = list.data ?? [];
  const urgent = urgentOpportunities(all, ws.clock.date);
  const columns = OPPORTUNITY_COLUMNS.filter((c) => showClosed || ACTIVE.includes(c.status));

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Opportunities"
        description="Scholarships, internships, exchanges and jobs you're considering, with deadlines, requirement checklists and application status."
        actions={
          <>
            <Button variant="secondary" onClick={() => setShowClosed((v) => !v)} aria-pressed={showClosed}>
              {showClosed ? "Hide closed" : "Show closed"}
            </Button>
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add opportunity
            </Button>
          </>
        }
      />
      {urgent.length ? (
        <p className="flex flex-wrap items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-[13px]">
          <CalendarClock className="size-4" /> Deadlines in the next two weeks: {urgent.map((o) => `${o.title} (${formatDate(o.deadline!, { day: "numeric", month: "short" })})`).join(", ")}
        </p>
      ) : null}
      {list.isPending ? (
        <Skeleton className="h-48" />
      ) : !all.length ? (
        <EmptyState icon={Briefcase} title="Nothing tracked yet" description="Add an opportunity to keep its deadline, requirements and status in one place." action={<Button onClick={() => setEditing("new")}>Add opportunity</Button>} />
      ) : (
        <div className="grid gap-4 overflow-x-auto pb-2 md:grid-flow-col md:auto-cols-[minmax(240px,1fr)]">
          {columns.map((col) => {
            const items = all.filter((o) => o.status === col.status).sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));
            return (
              <section key={col.status} aria-label={col.label} className="grid content-start gap-2 rounded-lg bg-surface-hover/50 p-2">
                <h2 className="px-1 text-[12.5px] font-medium text-muted-foreground">
                  {col.label} <span className="tabular">({items.length})</span>
                </h2>
                {items.map((o) => {
                  const cl = checklistProgress(o);
                  const days = o.deadline ? daysBetween(ws.clock.date, o.deadline) : null;
                  return (
                    <article key={o.id} className="grid gap-1.5 rounded-md border border-border bg-surface p-3">
                      <div className="flex items-start gap-1">
                        <p className="min-w-0 flex-1 text-[13.5px] font-medium">{o.title}</p>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${o.title}`}>
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => setEditing(o)}>
                              <Pencil /> Edit
                            </DropdownMenuItem>
                            {OPPORTUNITY_COLUMNS.filter((c) => c.status !== o.status).map((c) => (
                              <DropdownMenuItem key={c.status} onSelect={() => m.update.mutate({ id: o.id, patch: { status: c.status, ...(c.status === "applied" && !o.applied_on ? { applied_on: ws.clock.date } : {}) } })}>
                                Move to {c.label}
                              </DropdownMenuItem>
                            ))}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-danger" onSelect={() => m.remove.mutate(o.id)}>
                              <Trash2 /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                      <p className="text-[12px] text-muted-foreground">
                        {KIND_LABEL[o.kind]}
                        {o.organization ? ` · ${o.organization}` : ""}
                      </p>
                      {o.deadline ? (
                        <Badge variant={days != null && days < 0 ? "neutral" : days != null && days <= 7 ? "warning" : "outline"} className="w-fit">
                          {days != null && days < 0 ? `Closed ${formatDate(o.deadline, { day: "numeric", month: "short" })}` : days === 0 ? "Due today" : `Due ${formatDate(o.deadline, { day: "numeric", month: "short" })} · ${days} d`}
                        </Badge>
                      ) : null}
                      {cl.total ? (
                        <div className="grid gap-1">
                          <Progress value={(cl.done / cl.total) * 100} aria-label="Requirements done" />
                          <span className="text-[11.5px] text-muted-foreground tabular">
                            {cl.done}/{cl.total} requirements ready
                          </span>
                        </div>
                      ) : null}
                      {o.url ? (
                        <a href={o.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[12px] text-primary hover:underline">
                          <ExternalLink className="size-3" /> Listing
                        </a>
                      ) : null}
                    </article>
                  );
                })}
              </section>
            );
          })}
        </div>
      )}
      <Dialog open={editing != null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing && editing !== "new" ? "Edit opportunity" : "Add opportunity"}</DialogTitle>
            <DialogDescription>Track what&apos;s needed and where you are in the process.</DialogDescription>
          </DialogHeader>
          {editing ? <OpportunityForm key={editing === "new" ? "new" : editing.id} opportunity={editing === "new" ? null : editing} onClose={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function OpportunityForm({ opportunity: o, onClose }: { opportunity: Opportunity | null; onClose: () => void }) {
  const m = useEntityMutations("opportunities", { created: "Added", updated: "Saved" });
  const [v, setV] = React.useState({
    title: o?.title ?? "",
    kind: o?.kind ?? ("internship" as Opportunity["kind"]),
    organization: o?.organization ?? "",
    url: o?.url ?? "",
    location: o?.location ?? "",
    deadline: o?.deadline ?? "",
    status: o?.status ?? ("saved" as Opportunity["status"]),
    notes: o?.notes ?? "",
  });
  const [reqs, setReqs] = React.useState(o?.requirements ?? [{ id: "r1", text: "CV", done: false }, { id: "r2", text: "Motivation letter", done: false }]);
  const [newReq, setNewReq] = React.useState("");
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }));
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const patch = { ...v, organization: v.organization || null, url: v.url || null, location: v.location || null, deadline: v.deadline || null, notes: v.notes || null, requirements: reqs.filter((r) => r.text.trim()) };
        if (o) await m.update.mutateAsync({ id: o.id, patch });
        else await m.create.mutateAsync(patch);
        onClose();
      }}
    >
      <Field id="op-title" label="Title">
        <Input value={v.title} onChange={(e) => set({ title: e.target.value })} required maxLength={200} placeholder="e.g. Erasmus+ exchange, Summer internship" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="op-kind" label="Type">
          <Select value={v.kind} onValueChange={(x) => set({ kind: x as Opportunity["kind"] })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(KIND_LABEL).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="op-status" label="Status">
          <Select value={v.status} onValueChange={(x) => set({ status: x as Opportunity["status"] })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OPPORTUNITY_COLUMNS.map((c) => (
                <SelectItem key={c.status} value={c.status}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="op-org" label="Organisation" optional>
          <Input value={v.organization} onChange={(e) => set({ organization: e.target.value })} maxLength={200} />
        </Field>
        <Field id="op-deadline" label="Deadline" optional>
          <Input type="date" value={v.deadline} onChange={(e) => set({ deadline: e.target.value })} />
        </Field>
        <Field id="op-url" label="Link" optional>
          <Input value={v.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://…" />
        </Field>
        <Field id="op-loc" label="Location" optional>
          <Input value={v.location} onChange={(e) => set({ location: e.target.value })} maxLength={200} />
        </Field>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[13px] font-medium">Requirements</legend>
        {reqs.map((r, i) => (
          <div key={r.id} className="flex items-center gap-2">
            <Checkbox checked={r.done} onCheckedChange={(c) => setReqs((rs) => rs.map((x, j) => (j === i ? { ...x, done: c === true } : x)))} aria-label={`${r.text} ready`} />
            <Input value={r.text} onChange={(e) => setReqs((rs) => rs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} className={cn("h-8 text-[13px]", r.done && "line-through")} aria-label={`Requirement ${i + 1}`} maxLength={200} />
            <Button type="button" variant="ghost" size="icon-xs" aria-label={`Remove ${r.text}`} onClick={() => setReqs((rs) => rs.filter((_, j) => j !== i))}>
              <X />
            </Button>
          </div>
        ))}
        <div className="flex gap-2">
          <Input value={newReq} onChange={(e) => setNewReq(e.target.value)} placeholder="Add a requirement (transcript, references…)" aria-label="New requirement" className="h-8 text-[13px]" maxLength={200} />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!newReq.trim()}
            onClick={() => {
              setReqs((rs) => [...rs, { id: `r${Date.now()}`, text: newReq.trim(), done: false }]);
              setNewReq("");
            }}
          >
            Add
          </Button>
        </div>
      </fieldset>
      <Field id="op-notes" label="Notes" optional>
        <Textarea value={v.notes} onChange={(e) => set({ notes: e.target.value })} rows={3} maxLength={4000} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{o ? "Save" : "Add"}</Button>
      </DialogFooter>
    </form>
  );
}
