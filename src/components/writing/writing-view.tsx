"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bot, CheckCircle2, FilePen, Loader2, NotebookPen, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAiReady } from "@/components/ai/tutor-chat";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage, useEntities, useEntityMutations } from "@/lib/data/hooks";
import { adviceWithAi } from "@/lib/ai/client";
import type { Advice } from "@/lib/domain/briefing";
import { bibliography, checkCitations, STYLE_LABEL } from "@/lib/domain/citations";
import { readingEaseLabel, textStats, wordsPerDay } from "@/lib/domain/ecosystem";
import { richTextToPlain } from "@/lib/domain/notes";
import type { CitationStyle, RichNode, WritingProject } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { Formatted, ReferencesPanel } from "./references-panel";

const KIND_LABEL: Record<WritingProject["kind"], string> = { essay: "Essay", report: "Report", lab_report: "Lab report", thesis: "Thesis", article: "Article", presentation: "Presentation", other: "Other" };

export function WritingView() {
  const ws = useWorkspace();
  const projects = useEntities("writing_projects");
  const notes = useEntities("notes");
  const [creating, setCreating] = React.useState(false);
  const list = [...(projects.data ?? [])].sort((a, b) => Number(a.status === "done") - Number(b.status === "done") || (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"));
  return (
    <div className="grid gap-6">
      <PageHeader title="Writing" description="Essays and reports with word targets, citation checks and bibliographies in APA, MLA, Chicago, Harvard or IEEE — plus your reference library." />
      <Tabs defaultValue="projects">
        <TabsList aria-label="Writing sections">
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="references">References</TabsTrigger>
        </TabsList>
        <TabsContent value="projects" className="grid gap-4 pt-5">
          <div className="flex justify-end">
            <Button onClick={() => setCreating(true)}>
              <Plus /> New writing project
            </Button>
          </div>
          {projects.isPending ? (
            <Skeleton className="h-40" />
          ) : !list.length ? (
            <EmptyState icon={FilePen} title="No writing projects yet" description="A project links a draft note to a word target, deadline and citation style." action={<Button onClick={() => setCreating(true)}>New writing project</Button>} />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2" aria-label="Writing projects">
              {list.map((p) => {
                const note = notes.data?.find((n) => n.id === p.note_id);
                const words = note ? textStats(note.content_text).words : 0;
                const course = ws.courses.find((c) => c.id === p.course_id);
                return (
                  <li key={p.id}>
                    <Link href={`/writing/${p.id}`} className="grid gap-2 rounded-lg border border-border bg-surface p-4 hover:bg-surface-hover">
                      <span className="flex items-start gap-2">
                        <span className="min-w-0 flex-1 text-[14.5px] font-medium">{p.title}</span>
                        <Badge variant={p.status === "done" ? "success" : "neutral"}>{p.status}</Badge>
                      </span>
                      <span className="text-[12px] text-muted-foreground">
                        {KIND_LABEL[p.kind]} · {STYLE_LABEL[p.citation_style]}
                        {course ? ` · ${course.name}` : ""}
                        {p.due_date ? ` · due ${formatDate(p.due_date, { day: "numeric", month: "short" })}` : ""}
                      </span>
                      {p.target_words ? (
                        <span className="grid gap-1">
                          <Progress value={Math.min(100, (words / p.target_words) * 100)} aria-label="Words written" />
                          <span className="font-mono text-[11.5px] text-muted-foreground tabular">
                            {words} / {p.target_words} words
                          </span>
                        </span>
                      ) : (
                        <span className="font-mono text-[11.5px] text-muted-foreground tabular">{words} words</span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </TabsContent>
        <TabsContent value="references" className="pt-5">
          <ReferencesPanel />
        </TabsContent>
      </Tabs>
      <ProjectDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function ProjectDialog({ open, onClose, project }: { open: boolean; onClose: () => void; project?: WritingProject }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{project ? "Project settings" : "New writing project"}</DialogTitle>
          <DialogDescription>{project ? "Target, deadline and citation style." : "A draft note is created for you; write it in the Notes editor and cite with [@key]."}</DialogDescription>
        </DialogHeader>
        {open ? <ProjectForm project={project} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ProjectForm({ project, onClose }: { project?: WritingProject; onClose: () => void }) {
  const ws = useWorkspace();
  const repo = useRepository();
  const qc = useQueryClient();
  const router = useRouter();
  const [title, setTitle] = React.useState(project?.title ?? "");
  const [kind, setKind] = React.useState<WritingProject["kind"]>(project?.kind ?? "essay");
  const [course, setCourse] = React.useState(project?.course_id ?? "none");
  const [target, setTarget] = React.useState(project?.target_words ? String(project.target_words) : "");
  const [due, setDue] = React.useState(project?.due_date ?? "");
  const [style, setStyle] = React.useState<CitationStyle>(project?.citation_style ?? "apa");
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const patch = { title, kind, course_id: course === "none" ? null : course, target_words: target ? Number(target) : null, due_date: due || null, citation_style: style };
          if (project) await repo.update("writing_projects", project.id, patch);
          else {
            const content: RichNode = { type: "doc", content: [{ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: title || "Draft" }] }, { type: "paragraph", content: [] }] };
            const note = await repo.create("notes", { title: `${title || "Draft"} (draft)`, course_id: patch.course_id, content, content_text: richTextToPlain(content), tags: ["writing"] });
            const p = await repo.create("writing_projects", { ...patch, note_id: note.id, status: "drafting" });
            router.push(`/writing/${p.id}`);
          }
          await Promise.all([qc.invalidateQueries({ queryKey: entityKey("writing_projects") }), qc.invalidateQueries({ queryKey: entityKey("notes") })]);
          onClose();
        } catch (err) {
          toast.error(errorMessage(err));
        }
      }}
    >
      <Field id="wp-title" label="Title">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="wp-kind" label="Type">
          <Select value={kind} onValueChange={(v) => setKind(v as WritingProject["kind"])}>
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
        <Field id="wp-style" label="Citation style">
          <Select value={style} onValueChange={(v) => setStyle(v as CitationStyle)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(STYLE_LABEL) as CitationStyle[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {STYLE_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="wp-target" label="Word target" optional>
          <Input type="number" min={1} max={200000} value={target} onChange={(e) => setTarget(e.target.value)} className="tabular" />
        </Field>
        <Field id="wp-due" label="Due date" optional>
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
        <Field id="wp-course" label="Course" optional className="sm:col-span-2">
          <Select value={course} onValueChange={setCourse}>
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
      </div>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{project ? "Save" : "Create project"}</Button>
      </DialogFooter>
    </form>
  );
}

export function WritingProjectPage({ id }: { id: string }) {
  const ws = useWorkspace();
  const router = useRouter();
  const repo = useRepository();
  const qc = useQueryClient();
  const aiReady = useAiReady();
  const projects = useEntities("writing_projects");
  const notes = useEntities("notes");
  const refs = useEntities("references");
  const m = useEntityMutations("writing_projects");
  const [settings, setSettings] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<Advice | "loading" | null>(null);
  const p = projects.data?.find((x) => x.id === id);
  if (projects.isPending || notes.isPending) return <Skeleton className="h-96" />;
  if (!p) return <EmptyState icon={FilePen} title="Project not found" action={<Button asChild variant="secondary"><Link href="/writing">Writing</Link></Button>} />;
  const note = notes.data?.find((n) => n.id === p.note_id) ?? null;
  const text = note?.content_text ?? "";
  const stats = textStats(text);
  const perDay = wordsPerDay(stats.words, p.target_words, ws.clock.date, p.due_date);
  const check = checkCitations(text, refs.data ?? []);
  const citedRefs = (refs.data ?? []).filter((r) => check.cited.includes(r.citation_key));
  const bib = bibliography(citedRefs, p.citation_style, check.cited);

  const insertBibliography = async () => {
    if (!note || !bib.length) return;
    const content = note.content as RichNode;
    // Replace an earlier reference list: everything from the last "References" heading onwards.
    const all = content.content ?? [];
    const idx = all.map((b) => b.type === "heading" && richTextToPlain(b).trim().toLowerCase() === "references").lastIndexOf(true);
    const blocks = idx === -1 ? all : all.slice(0, idx);
    const plainItalic = (s: string): RichNode[] => s.split(/(\*[^*]+\*)/g).filter(Boolean).map((part) => (part.startsWith("*") && part.endsWith("*") && part.length > 2 ? { type: "text", text: part.slice(1, -1), marks: [{ type: "italic" }] } : { type: "text", text: part }));
    const next: RichNode = { type: "doc", content: [...blocks, { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "References" }] }, ...bib.map((b) => ({ type: "paragraph", content: plainItalic(b) }))] };
    try {
      await repo.update("notes", note.id, { content: next, content_text: richTextToPlain(next) });
      await qc.invalidateQueries({ queryKey: entityKey("notes") });
      toast.success("Reference list added to the end of your draft");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const askFeedback = async () => {
    setFeedback("loading");
    try {
      const res = await adviceWithAi<Advice>({ kind: "writing", facts: `Assignment: ${p.title} (${KIND_LABEL[p.kind]}${p.target_words ? `, target ${p.target_words} words` : ""}).\nDraft:\n${text.slice(0, 38000)}` });
      setFeedback(res.data);
      await repo.create("ai_usage", { feature: "writing_feedback", model: res.model || "unknown", input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens }).catch(() => undefined);
    } catch (e) {
      setFeedback(null);
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="grid gap-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link href="/writing">← Writing</Link>
      </Button>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{p.title}</h1>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {KIND_LABEL[p.kind]} · {STYLE_LABEL[p.citation_style]}
            {p.due_date ? ` · due ${formatDate(p.due_date)}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {note ? (
            <Button asChild>
              <Link href={`/notes/${note.id}`}>
                <NotebookPen /> Open draft
              </Link>
            </Button>
          ) : null}
          <Select value={p.status} onValueChange={(v) => m.update.mutate({ id: p.id, patch: { status: v as WritingProject["status"] } })}>
            <SelectTrigger className="w-36" aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["planning", "drafting", "revising", "done"].map((s) => (
                <SelectItem key={s} value={s}>
                  {s[0]!.toUpperCase() + s.slice(1)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="secondary" onClick={() => setSettings(true)}>
            Settings
          </Button>
          <Button variant="ghost" size="icon" aria-label="Delete project" onClick={() => setDeleting(true)}>
            <Trash2 />
          </Button>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Draft statistics">
        <Stat label="Words" value={p.target_words ? `${stats.words} / ${p.target_words}` : String(stats.words)} hint={perDay ? `${perDay} words a day to finish on time` : stats.words >= (p.target_words ?? Infinity) ? "Target reached" : undefined} />
        <Stat label="Avg sentence" value={`${stats.avgSentenceWords} words`} hint={stats.longSentences ? `${stats.longSentences} sentence${stats.longSentences === 1 ? "" : "s"} over 35 words` : "No very long sentences"} />
        <Stat label="Reading ease" value={stats.readingEase == null ? "—" : String(stats.readingEase)} hint={readingEaseLabel(stats.readingEase)} />
        <Stat label="Citations" value={String(check.cited.length)} hint={`${check.missing.length} missing from your library`} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="grid content-start gap-3 rounded-lg border border-border bg-surface p-4" aria-labelledby="cit-h">
          <h2 id="cit-h" className="text-[13.5px] font-medium">
            Citations
          </h2>
          <p className="text-[12.5px] text-muted-foreground">Cite in your draft with [@key] — for example [@smith2020] or [@smith2020, p. 4]. Keys are listed under References.</p>
          {check.missing.length ? (
            <p className="flex items-start gap-1.5 text-[12.5px] text-warning">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> Not in your library: {check.missing.map((k) => `@${k}`).join(", ")}
            </p>
          ) : check.cited.length ? (
            <p className="flex items-center gap-1.5 text-[12.5px] text-success">
              <CheckCircle2 className="size-3.5" /> Every citation matches a reference.
            </p>
          ) : null}
          {bib.length ? (
            <>
              <ol className="grid gap-2 text-[13px] leading-relaxed" aria-label="Reference list">
                {bib.map((b) => (
                  <li key={b}>
                    <Formatted text={b} />
                  </li>
                ))}
              </ol>
              <Button size="sm" variant="secondary" className="w-fit" onClick={() => void insertBibliography()} disabled={!note}>
                Add reference list to the draft
              </Button>
            </>
          ) : (
            <p className="text-[12.5px] text-subtle-foreground">No citations in the draft yet.</p>
          )}
        </section>

        <section className="grid content-start gap-3 rounded-lg border border-border bg-surface p-4" aria-labelledby="fb-h">
          <h2 id="fb-h" className="text-[13.5px] font-medium">
            Feedback
          </h2>
          <p className="text-[12.5px] text-muted-foreground">AI feedback points to issues in structure, argument, evidence and clarity. It never writes or rewrites your text.</p>
          {aiReady ? (
            feedback && feedback !== "loading" ? (
              <div className="grid gap-1.5 text-[13px]">
                <p className="flex items-center gap-1.5 font-medium">
                  <Bot className="size-4" /> {feedback.headline}
                </p>
                <ul className="grid gap-1 text-muted-foreground">
                  {feedback.points.map((x, i) => (
                    <li key={i}>• {x}</li>
                  ))}
                </ul>
                <Button size="sm" variant="ghost" className="w-fit" onClick={() => void askFeedback()}>
                  Ask again
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="secondary" className="w-fit" disabled={feedback === "loading" || stats.words < 50} onClick={() => void askFeedback()}>
                {feedback === "loading" ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Bot />} {stats.words < 50 ? "Write at least 50 words first" : "Get feedback on this draft"}
              </Button>
            )
          ) : (
            <p className="text-[12.5px] text-subtle-foreground">AI feedback isn&apos;t available (not set up on this server, or turned off).</p>
          )}
        </section>
      </div>
      <ProjectDialog open={settings} onClose={() => setSettings(false)} project={p} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        destructive
        title="Delete this writing project?"
        description="The draft note and your references are kept."
        confirmLabel="Delete project"
        onConfirm={async () => {
          await m.remove.mutateAsync(p.id);
          router.push("/writing");
        }}
      />
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-4 py-3">
      <p className="text-[11.5px] text-muted-foreground">{label}</p>
      <p className="font-mono text-[18px] font-medium tabular">{value}</p>
      {hint ? <p className="text-[11px] text-subtle-foreground">{hint}</p> : null}
    </div>
  );
}
