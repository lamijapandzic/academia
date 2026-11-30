"use client";

import * as React from "react";
import { ArrowRight, Network, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { conceptMastery, layoutLevels, readyToLearn, wouldCreateCycle, type Mastery } from "@/lib/domain/learning-insights";
import type { KnowledgeNode } from "@/lib/domain/types";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

const LEVEL_STYLE: Record<Mastery["level"], { label: string; className: string }> = {
  none: { label: "No evidence", className: "border-border bg-surface text-muted-foreground" },
  weak: { label: "Weak", className: "border-danger/50 bg-danger/10" },
  developing: { label: "Developing", className: "border-warning/50 bg-warning/10" },
  solid: { label: "Solid", className: "border-success/40 bg-success/10" },
  strong: { label: "Strong", className: "border-success bg-success/15" },
};

function useMastery(nodes: KnowledgeNode[]) {
  const cards = useEntities("flashcards");
  const questions = useEntities("questions");
  const qa = useEntities("question_attempts");
  const attempts = useEntities("test_attempts");
  const mistakes = useEntities("mistakes");
  const [now] = React.useState(() => new Date());
  return React.useMemo(() => {
    const at = new Map((attempts.data ?? []).map((a) => [a.id, a.finished_at ?? a.started_at]));
    const rows = (qa.data ?? []).map((r) => ({ ...r, at: at.get(r.attempt_id) ?? r.created_at }));
    const data = { cards: cards.data ?? [], questions: questions.data ?? [], attempts: rows, mistakes: mistakes.data ?? [] };
    return new Map(nodes.map((n) => [n.id, conceptMastery(n.id, data, now)]));
  }, [nodes, cards.data, questions.data, qa.data, attempts.data, mistakes.data, now]);
}

export function KnowledgeMapView({ courseId: fixedCourse, embedded }: { courseId?: string; embedded?: boolean }) {
  const ws = useWorkspace();
  const [courseId, setCourseId] = React.useState(fixedCourse ?? ws.semesterCourses[0]?.id ?? ws.courses[0]?.id ?? "");
  const allNodes = useEntities("knowledge_nodes");
  const allEdges = useEntities("knowledge_edges");
  const nodeM = useEntityMutations("knowledge_nodes");
  const edgeM = useEntityMutations("knowledge_edges");
  const nodes = React.useMemo(() => (allNodes.data ?? []).filter((n) => n.course_id === courseId), [allNodes.data, courseId]);
  const ids = new Set(nodes.map((n) => n.id));
  const edges = (allEdges.data ?? []).filter((e) => ids.has(e.from_node_id) && ids.has(e.to_node_id));
  const mastery = useMastery(nodes);
  const levels = layoutLevels(nodes, edges);
  const next = new Set(readyToLearn(nodes, edges, mastery));
  const [selected, setSelected] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState<KnowledgeNode | "new" | null>(null);
  const sel = nodes.find((n) => n.id === selected) ?? null;
  const byId = new Map(nodes.map((n) => [n.id, n]));

  const addEdge = async (from: string, to: string) => {
    if (wouldCreateCycle(edges, from, to)) {
      toast.error("That would make a loop of prerequisites.");
      return;
    }
    await edgeM.create.mutateAsync({ from_node_id: from, to_node_id: to });
  };

  if (!ws.courses.length) return <EmptyState icon={Network} title="Add a course first" description="Knowledge maps belong to a course." />;

  return (
    <div className="grid gap-6">
      {embedded ? null : (
        <PageHeader
          title="Knowledge Map"
          description="The concepts of a course and what each builds on. Mastery is estimated from your own practice answers, flashcard reviews and open mistakes — every estimate explains its evidence."
          actions={
            <>
              <Select value={courseId} onValueChange={(v) => (setCourseId(v), setSelected(null))}>
                <SelectTrigger className="w-60" aria-label="Course">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ws.courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={() => setEditing("new")}>
                <Plus /> Concept
              </Button>
            </>
          }
        />
      )}
      {embedded ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-muted-foreground">Concepts, prerequisites and evidence-based mastery.</p>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> Concept
          </Button>
        </div>
      ) : null}

      {allNodes.isPending ? (
        <Skeleton className="h-64" />
      ) : !nodes.length ? (
        <EmptyState icon={Network} title="No concepts yet" description="Add the main concepts of this course, then link prerequisites. Tag flashcards and practice questions with concepts to see mastery." action={<Button onClick={() => setEditing("new")}>Add a concept</Button>} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section aria-label="Map" className="grid gap-4 overflow-x-auto rounded-lg border border-border bg-surface-hover/40 p-4">
            {levels.map((level, li) => (
              <div key={li} className="grid gap-2">
                <p className="text-[11px] font-medium tracking-wide text-subtle-foreground uppercase">{li === 0 ? "Foundations" : `Level ${li + 1}`}</p>
                <ul className="flex flex-wrap gap-2">
                  {level.map((id) => {
                    const n = byId.get(id)!;
                    const ms = mastery.get(id)!;
                    const prereqs = edges.filter((e) => e.to_node_id === id).map((e) => byId.get(e.from_node_id)?.name).filter(Boolean);
                    return (
                      <li key={id}>
                        <button
                          type="button"
                          onClick={() => setSelected(id)}
                          aria-pressed={selected === id}
                          className={cn("grid min-w-[150px] gap-0.5 rounded-lg border px-3 py-2 text-left transition-shadow", LEVEL_STYLE[ms.level].className, selected === id && "ring-2 ring-ring")}
                        >
                          <span className="text-[13.5px] font-medium text-foreground">{n.name}</span>
                          <span className={cn("flex items-center gap-1.5 text-[11.5px]", ms.level === "none" ? "text-muted-foreground" : "text-foreground")}>
                            {ms.score != null ? <span className="font-mono tabular">{Math.round(ms.score * 100)}%</span> : null}
                            {LEVEL_STYLE[ms.level].label}
                            {next.has(id) ? <Badge variant="primary">Next</Badge> : null}
                          </span>
                          {prereqs.length ? <span className={cn("truncate text-[11px]", ms.level === "none" ? "text-subtle-foreground" : "text-foreground/80")}>needs {prereqs.join(", ")}</span> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </section>

          <aside aria-label="Concept details" className="grid content-start gap-4">
            {sel ? (
              <ConceptPanel
                node={sel}
                mastery={mastery.get(sel.id)!}
                nodes={nodes}
                prereqIds={edges.filter((e) => e.to_node_id === sel.id).map((e) => e.from_node_id)}
                dependentIds={edges.filter((e) => e.from_node_id === sel.id).map((e) => e.to_node_id)}
                onAddPrereq={(from) => void addEdge(from, sel.id)}
                onRemovePrereq={(from) => {
                  const e = edges.find((x) => x.from_node_id === from && x.to_node_id === sel.id);
                  if (e) edgeM.remove.mutate(e.id);
                }}
                onEdit={() => setEditing(sel)}
                onDelete={() => nodeM.remove.mutate(sel.id, { onSuccess: () => setSelected(null) })}
              />
            ) : (
              <div className="grid gap-2 rounded-lg border border-dashed border-border p-4 text-[13px] text-muted-foreground">
                <p>Select a concept to see its evidence and edit prerequisites.</p>
                {next.size ? (
                  <p>
                    Ready to learn next: <span className="text-foreground">{[...next].map((id) => byId.get(id)?.name).join(", ")}</span> — their prerequisites are solid.
                  </p>
                ) : null}
              </div>
            )}
            <ul className="grid gap-1 text-[11.5px] text-muted-foreground" aria-label="Legend">
              {(Object.keys(LEVEL_STYLE) as Mastery["level"][]).map((l) => (
                <li key={l} className="flex items-center gap-2">
                  <span className={cn("size-3 rounded-sm border", LEVEL_STYLE[l].className)} aria-hidden /> {LEVEL_STYLE[l].label}
                  {l === "solid" ? " (≥ 70%)" : l === "strong" ? " (≥ 85%)" : l === "developing" ? " (≥ 50%)" : ""}
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}
      <NodeDialog node={editing === "new" ? null : editing} open={editing != null} courseId={courseId} nextPosition={nodes.length} onClose={() => setEditing(null)} />
    </div>
  );
}

function ConceptPanel({
  node,
  mastery,
  nodes,
  prereqIds,
  dependentIds,
  onAddPrereq,
  onRemovePrereq,
  onEdit,
  onDelete,
}: {
  node: KnowledgeNode;
  mastery: Mastery;
  nodes: KnowledgeNode[];
  prereqIds: string[];
  dependentIds: string[];
  onAddPrereq: (id: string) => void;
  onRemovePrereq: (id: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const name = (id: string) => nodes.find((n) => n.id === id)?.name ?? "?";
  const candidates = nodes.filter((n) => n.id !== node.id && !prereqIds.includes(n.id));
  return (
    <div className="grid gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-[15px] font-semibold">{node.name}</h2>
        <Button variant="ghost" size="icon-xs" aria-label={`Edit ${node.name}`} onClick={onEdit}>
          <Pencil />
        </Button>
        <Button variant="ghost" size="icon-xs" aria-label={`Delete ${node.name}`} onClick={onDelete}>
          <Trash2 />
        </Button>
      </div>
      {node.description ? <p className="text-[13px] text-muted-foreground">{node.description}</p> : null}
      <div className="grid gap-1 rounded-md bg-surface-hover/60 p-3 text-[12.5px]">
        <p className="font-medium">
          Mastery: {mastery.score != null ? <span className="font-mono tabular">{Math.round(mastery.score * 100)}%</span> : null} {LEVEL_STYLE[mastery.level].label}
        </p>
        <p className="text-muted-foreground">{mastery.explanation}</p>
        <p className="text-[11.5px] text-subtle-foreground">An estimate from your own activity, not a grade.</p>
      </div>
      <div className="grid gap-1.5">
        <p className="text-[12px] font-medium text-muted-foreground">Builds on</p>
        {prereqIds.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {prereqIds.map((id) => (
              <li key={id}>
                <Badge variant="neutral">
                  {name(id)}
                  <button type="button" onClick={() => onRemovePrereq(id)} aria-label={`Remove prerequisite ${name(id)}`} className="ml-1 hover:text-danger">
                    <X className="size-3" />
                  </button>
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[12px] text-subtle-foreground">No prerequisites.</p>
        )}
        {candidates.length ? (
          <Select value="" onValueChange={onAddPrereq}>
            <SelectTrigger className="h-8 text-[12.5px]" aria-label={`Add a prerequisite to ${node.name}`}>
              <SelectValue placeholder="Add a prerequisite…" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((n) => (
                <SelectItem key={n.id} value={n.id}>
                  {n.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>
      {dependentIds.length ? (
        <p className="flex flex-wrap items-center gap-1 text-[12px] text-muted-foreground">
          <ArrowRight className="size-3" /> Needed for {dependentIds.map(name).join(", ")}
        </p>
      ) : null}
    </div>
  );
}

function NodeDialog({ node, open, courseId, nextPosition, onClose }: { node: KnowledgeNode | null; open: boolean; courseId: string; nextPosition: number; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{node ? "Edit concept" : "New concept"}</DialogTitle>
          <DialogDescription>A topic or skill you need to master, e.g. “Integration by parts”.</DialogDescription>
        </DialogHeader>
        {open ? <NodeForm key={node?.id ?? "new"} node={node} courseId={courseId} nextPosition={nextPosition} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function NodeForm({ node, courseId, nextPosition, onClose }: { node: KnowledgeNode | null; courseId: string; nextPosition: number; onClose: () => void }) {
  const m = useEntityMutations("knowledge_nodes", { created: "Concept added", updated: "Saved" });
  const [name, setName] = React.useState(node?.name ?? "");
  const [description, setDescription] = React.useState(node?.description ?? "");
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (node) await m.update.mutateAsync({ id: node.id, patch: { name, description: description || null } });
        else await m.create.mutateAsync({ course_id: courseId, name, description: description || null, position: nextPosition });
        onClose();
      }}
    >
      <Field id="kn-name" label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} autoFocus />
      </Field>
      <Field id="kn-desc" label="Description" optional>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={2000} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{node ? "Save" : "Add concept"}</Button>
      </DialogFooter>
    </form>
  );
}
