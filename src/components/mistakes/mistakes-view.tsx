"use client";

import * as React from "react";
import { CheckCircle2, ClipboardList, MoreHorizontal, Pencil, Plus, RotateCcw, Search, Trash2, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { CourseDot } from "@/components/academic/course-dot";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { MISTAKE_CATEGORY_LABEL, mistakePatterns } from "@/lib/domain/learning-insights";
import { foldText } from "@/lib/domain/notes";
import type { Mistake, MistakeCategory } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

export function MistakesView({ courseId, embedded }: { courseId?: string; embedded?: boolean }) {
  const ws = useWorkspace();
  const mistakes = useEntities("mistakes");
  const nodes = useEntities("knowledge_nodes");
  const m = useEntityMutations("mistakes", { removed: "Mistake deleted" });
  const [editing, setEditing] = React.useState<Mistake | "new" | null>(null);
  const [query, setQuery] = React.useState("");
  const [course, setCourse] = React.useState(courseId ?? "all");
  const [category, setCategory] = React.useState<MistakeCategory | "all">("all");
  const [showResolved, setShowResolved] = React.useState(false);
  const scoped = (mistakes.data ?? []).filter((x) => (course === "all" ? true : course === "none" ? x.course_id == null : x.course_id === course));
  const patterns = mistakePatterns(scoped, nodes.data ?? [], ws.clock.date);
  const list = scoped
    .filter((x) => showResolved || !x.resolved_at)
    .filter((x) => category === "all" || x.category === category)
    .filter((x) => !query.trim() || foldText(`${x.description} ${x.topic ?? ""} ${x.correction ?? ""}`).includes(foldText(query.trim())))
    .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at));
  const recurring = patterns.filter((p) => p.recurring);

  return (
    <div className="grid gap-6">
      {embedded ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-muted-foreground">Mistakes logged for this course.</p>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> Log a mistake
          </Button>
        </div>
      ) : (
        <PageHeader
          title="Mistake Journal"
          description="Write down what went wrong, why, and how to avoid it next time. Patterns show which kinds of mistakes and topics keep coming back."
          actions={
            <Button onClick={() => setEditing("new")}>
              <Plus /> Log a mistake
            </Button>
          }
        />
      )}

      {patterns.length ? (
        <section aria-labelledby="patterns-h" className="grid gap-3 rounded-lg border border-border bg-surface p-4">
          <h2 id="patterns-h" className="flex items-center gap-1.5 text-[13px] font-medium">
            <TrendingUp className="size-4" /> Patterns
          </h2>
          {recurring.length ? (
            <p className="text-[13px]">
              Recurring in the last 30 days: {recurring.map((p, i) => (
                <React.Fragment key={`${p.kind}:${p.key}`}>
                  {i ? ", " : ""}
                  <strong>{p.label}</strong> ({p.recent}×)
                </React.Fragment>
              ))}
              . Focus your next review there.
            </p>
          ) : (
            <p className="text-[13px] text-muted-foreground">No pattern has repeated three or more times in the last 30 days.</p>
          )}
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {patterns.slice(0, 8).map((p) => (
              <li key={`${p.kind}:${p.key}`} className="flex items-center gap-2 text-[12.5px]">
                <Badge variant={p.recurring ? "warning" : "outline"}>{p.kind === "category" ? "Type" : "Topic"}</Badge>
                <span className="min-w-0 flex-1 truncate">{p.label}</span>
                <span className="font-mono text-muted-foreground tabular">
                  {p.count} total · {p.unresolved} open
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search mistakes" aria-label="Search mistakes" className="pl-9" />
        </div>
        {!courseId ? (
          <Select value={course} onValueChange={setCourse}>
            <SelectTrigger className="sm:w-48" aria-label="Filter by course">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All courses</SelectItem>
              <SelectItem value="none">No course</SelectItem>
              {ws.courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <Select value={category} onValueChange={(v) => setCategory(v as typeof category)}>
          <SelectTrigger className="sm:w-52" aria-label="Filter by type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {(Object.keys(MISTAKE_CATEGORY_LABEL) as MistakeCategory[]).map((k) => (
              <SelectItem key={k} value={k}>
                {MISTAKE_CATEGORY_LABEL[k]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="flex items-center gap-2">
          <Switch id="m-resolved" checked={showResolved} onCheckedChange={setShowResolved} />
          <Label htmlFor="m-resolved" className="text-[13px] font-normal">
            Resolved
          </Label>
        </div>
      </div>

      {mistakes.isPending ? (
        <Skeleton className="h-40" />
      ) : !list.length ? (
        <EmptyState icon={ClipboardList} title={scoped.length ? "Nothing matches" : "No mistakes logged"} description={scoped.length ? undefined : "Log mistakes from practice results or after an exam. Writing down the fix is what makes them stick."} />
      ) : (
        <ul className="grid gap-2" aria-label="Mistakes">
          {list.map((x) => {
            const c = ws.courses.find((y) => y.id === x.course_id);
            const node = nodes.data?.find((n) => n.id === x.node_id);
            return (
              <li key={x.id} className={cn("grid gap-1.5 rounded-lg border border-border bg-surface p-4", x.resolved_at && "opacity-80")}>
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 text-[14px] whitespace-pre-wrap">{x.description}</p>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-xs" aria-label="Mistake actions">
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => m.update.mutate({ id: x.id, patch: { resolved_at: x.resolved_at ? null : new Date().toISOString() } })}>
                        {x.resolved_at ? <RotateCcw /> : <CheckCircle2 />} {x.resolved_at ? "Reopen" : "Mark resolved"}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setEditing(x)}>
                        <Pencil /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-danger" onSelect={() => m.remove.mutate(x.id)}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {x.correction ? (
                  <p className="text-[13px]">
                    <span className="font-medium text-success">Fix: </span>
                    {x.correction}
                  </p>
                ) : null}
                {x.prevention ? (
                  <p className="text-[13px]">
                    <span className="font-medium">Next time: </span>
                    {x.prevention}
                  </p>
                ) : null}
                <p className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted-foreground">
                  <Badge variant="outline">{MISTAKE_CATEGORY_LABEL[x.category]}</Badge>
                  {node ? <Badge variant="primary">{node.name}</Badge> : x.topic ? <Badge variant="neutral">{x.topic}</Badge> : null}
                  {c ? (
                    <span className="flex items-center gap-1">
                      <CourseDot color={c.color} /> {c.code ?? c.name}
                    </span>
                  ) : null}
                  <span>{formatDate(x.occurred_on)}</span>
                  {x.resolved_at ? <Badge variant="success">Resolved</Badge> : null}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      <MistakeDialog open={editing != null} mistake={editing === "new" ? null : editing} onClose={() => setEditing(null)} defaults={courseId ? { course_id: courseId } : undefined} />
    </div>
  );
}

export function MistakeDialog({ open, mistake, onClose, defaults }: { open: boolean; mistake: Mistake | null; onClose: () => void; defaults?: Partial<Mistake> }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{mistake ? "Edit mistake" : "Log a mistake"}</DialogTitle>
          <DialogDescription>What happened, the correct approach, and one concrete thing to do differently.</DialogDescription>
        </DialogHeader>
        {open ? <MistakeForm key={mistake?.id ?? "new"} mistake={mistake} defaults={defaults} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function MistakeForm({ mistake, defaults, onClose }: { mistake: Mistake | null; defaults?: Partial<Mistake>; onClose: () => void }) {
  const ws = useWorkspace();
  const nodes = useEntities("knowledge_nodes");
  const m = useEntityMutations("mistakes", { created: "Mistake logged", updated: "Saved" });
  const init = { ...defaults, ...mistake };
  const [description, setDescription] = React.useState(init.description ?? "");
  const [correction, setCorrection] = React.useState(init.correction ?? "");
  const [prevention, setPrevention] = React.useState(init.prevention ?? "");
  const [category, setCategory] = React.useState<MistakeCategory>(init.category ?? "conceptual");
  const [course, setCourse] = React.useState(init.course_id ?? "none");
  const [node, setNode] = React.useState(init.node_id ?? "none");
  const [topic, setTopic] = React.useState(init.topic ?? "");
  const [date, setDate] = React.useState(init.occurred_on ?? ws.clock.date);
  const concepts = (nodes.data ?? []).filter((n) => course === "none" || n.course_id === course);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const patch = {
          description,
          correction: correction || null,
          prevention: prevention || null,
          category,
          course_id: course === "none" ? null : course,
          node_id: node === "none" ? null : node,
          topic: topic || null,
          occurred_on: date,
        };
        if (mistake) await m.update.mutateAsync({ id: mistake.id, patch });
        else await m.create.mutateAsync({ ...patch, source: defaults?.source ?? "manual", question_id: defaults?.question_id ?? null });
        onClose();
      }}
    >
      <Field id="mk-desc" label="What went wrong">
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} required maxLength={4000} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="mk-cat" label="Type of mistake">
          <Select value={category} onValueChange={(v) => setCategory(v as MistakeCategory)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(MISTAKE_CATEGORY_LABEL) as MistakeCategory[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {MISTAKE_CATEGORY_LABEL[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="mk-date" label="When">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field id="mk-course" label="Course" optional>
          <Select value={course} onValueChange={(v) => (setCourse(v), setNode("none"))}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No course</SelectItem>
              {ws.courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {concepts.length ? (
          <Field id="mk-node" label="Concept" optional>
            <Select value={node} onValueChange={setNode}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">None</SelectItem>
                {concepts.map((n) => (
                  <SelectItem key={n.id} value={n.id}>
                    {n.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : (
          <Field id="mk-topic" label="Topic" optional>
            <Input value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={120} placeholder="e.g. Integration by parts" />
          </Field>
        )}
      </div>
      <Field id="mk-fix" label="The correct approach" optional>
        <Textarea value={correction} onChange={(e) => setCorrection(e.target.value)} rows={2} maxLength={4000} />
      </Field>
      <Field id="mk-prevent" label="Next time I will…" optional>
        <Textarea value={prevention} onChange={(e) => setPrevention(e.target.value)} rows={2} maxLength={2000} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{mistake ? "Save" : "Log mistake"}</Button>
      </DialogFooter>
    </form>
  );
}
