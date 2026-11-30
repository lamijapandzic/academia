"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, FileQuestion, GripVertical, MoreHorizontal, Pencil, Play, Plus, Sparkles, Timer, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { RichAnswer } from "@/components/ai/rich-answer";
import { GenerateDialog } from "@/components/ai/generate-dialog";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage, useEntities, useEntityMutations } from "@/lib/data/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { parseNumber } from "@/lib/domain/practice";
import type { PracticeSet, Question, QuestionAnswer, QuestionChoice, QuestionKind } from "@/lib/domain/types";
import { formatRelative } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { SetDialog } from "./practice-view";

export const KIND_LABEL: Record<QuestionKind, string> = {
  single_choice: "Single choice",
  multiple_choice: "Multiple choice",
  true_false: "True / false",
  numeric: "Numeric",
  short_text: "Short answer",
  free_response: "Open answer",
};

export function SetPage() {
  const { setId } = useParams<{ setId: string }>();
  const sets = useEntities("practice_sets");
  const set = sets.data?.find((s) => s.id === setId);
  if (sets.isPending) return <Skeleton className="h-96" />;
  if (!set)
    return (
      <EmptyState
        icon={FileQuestion}
        title="Practice set not found"
        action={
          <Button asChild variant="secondary">
            <Link href="/practice">Practice Center</Link>
          </Button>
        }
      />
    );
  return <SetWorkspace set={set} />;
}

function SetWorkspace({ set }: { set: PracticeSet }) {
  const ws = useWorkspace();
  const router = useRouter();
  const repo = useRepository();
  const qc = useQueryClient();
  const questions = useEntities("questions");
  const attempts = useEntities("test_attempts");
  const m = useEntityMutations("questions");
  const [editing, setEditing] = React.useState<Question | "new" | null>(null);
  const [editSet, setEditSet] = React.useState(false);
  const [generate, setGenerate] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const qs = (questions.data ?? []).filter((q) => q.set_id === set.id).sort((a, b) => a.position - b.position);
  const history = (attempts.data ?? []).filter((a) => a.set_id === set.id && a.finished_at).sort((a, b) => b.started_at.localeCompare(a.started_at));
  const course = ws.courses.find((c) => c.id === set.course_id);

  const start = async (mode: "practice" | "mock") => {
    setStarting(true);
    try {
      const attempt = await repo.create("test_attempts", { set_id: set.id, mode, started_at: new Date().toISOString() });
      await qc.invalidateQueries({ queryKey: entityKey("test_attempts") });
      router.push(`/practice/attempts/${attempt.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
      setStarting(false);
    }
  };

  return (
    <div className="grid gap-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link href={course ? `/courses/${course.id}?tab=practice` : "/practice"}>
          <ArrowLeft /> {course ? course.name : "Practice Center"}
        </Link>
      </Button>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{set.title}</h1>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {qs.length} question{qs.length === 1 ? "" : "s"} · {qs.reduce((s, q) => s + q.points, 0)} points
            {set.time_limit_minutes ? ` · ${set.time_limit_minutes}-minute mock` : ""}
            {set.pass_percent != null ? ` · pass ${set.pass_percent}%` : ""}
          </p>
          {set.description ? <p className="mt-2 max-w-prose text-[13.5px]">{set.description}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!qs.length || starting} onClick={() => void start("practice")}>
            <Play /> Practise
          </Button>
          <Button variant="secondary" disabled={!qs.length || starting} onClick={() => void start("mock")}>
            <Timer /> Mock exam
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon" aria-label="More set actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setEditing("new")}>
                <Plus /> Add question
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setGenerate(true)}>
                <Sparkles /> Generate from notes (AI)
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setEditSet(true)}>
                <Pencil /> Set settings
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <section className="grid gap-2" aria-labelledby="q-h">
        <div className="flex items-center justify-between">
          <h2 id="q-h" className="text-[13px] font-medium">
            Questions
          </h2>
          <Button size="sm" variant="ghost" onClick={() => setEditing("new")}>
            <Plus /> Add question
          </Button>
        </div>
        {questions.isPending ? (
          <Skeleton className="h-32" />
        ) : !qs.length ? (
          <EmptyState compact icon={FileQuestion} title="No questions yet" description="Add questions with answer keys so they can be graded automatically." />
        ) : (
          <ol className="divide-y divide-border rounded-lg border border-border bg-surface">
            {qs.map((q, i) => (
              <li key={q.id} className="flex items-start gap-3 px-4 py-3">
                <GripVertical className="mt-1 size-3.5 shrink-0 text-subtle-foreground" aria-hidden />
                <span className="mt-0.5 font-mono text-[12px] text-muted-foreground tabular">{i + 1}.</span>
                <div className="grid min-w-0 flex-1 gap-1">
                  <div className="text-[13.5px]">
                    <RichAnswer text={q.prompt} citations={[]} />
                  </div>
                  <p className="flex flex-wrap gap-2 text-[11.5px] text-subtle-foreground">
                    <Badge variant="outline">{KIND_LABEL[q.kind]}</Badge>
                    <span className="tabular">
                      {q.points} pt{q.points === 1 ? "" : "s"}
                    </span>
                  </p>
                </div>
                <Button variant="ghost" size="icon-xs" aria-label={`Edit question ${i + 1}`} onClick={() => setEditing(q)}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon-xs" aria-label={`Delete question ${i + 1}`} onClick={() => m.remove.mutate(q.id)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ol>
        )}
      </section>

      {history.length ? (
        <section className="grid gap-2" aria-labelledby="h-h">
          <h2 id="h-h" className="text-[13px] font-medium">
            Attempts
          </h2>
          <ul className="grid gap-1.5">
            {history.map((a) => (
              <li key={a.id}>
                <Link href={`/practice/attempts/${a.id}`} className="flex items-center gap-3 rounded-md border border-border bg-surface px-3 py-2 text-[13px] hover:bg-surface-hover">
                  <Badge variant={a.mode === "mock" ? "info" : "neutral"}>{a.mode === "mock" ? "Mock" : "Practice"}</Badge>
                  <span className="font-mono tabular">{a.max_points ? `${Math.round(((a.score_points ?? 0) / a.max_points) * 100)}%` : "—"}</span>
                  {a.pending_points ? <span className="text-[12px] text-warning">{a.pending_points} pts to assess</span> : null}
                  <span className="ml-auto text-[12px] text-muted-foreground">{formatRelative(a.finished_at!)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <QuestionDialog set={set} question={editing === "new" ? null : editing} open={editing != null} onClose={() => setEditing(null)} nextPosition={qs.length} />
      <SetDialog set={set} open={editSet} onClose={() => setEditSet(false)} defaultCourseId={set.course_id} />
      <GenerateDialog
        kind="questions"
        open={generate}
        onOpenChange={setGenerate}
        courseId={set.course_id}
        onAccept={async (items) => {
          const rows = items.map((it, i) => ({
            set_id: set.id,
            kind: it.kind,
            prompt: it.prompt,
            choices: it.choices.map((c, j) => ({ id: String.fromCharCode(97 + j), text: c.text, correct: c.correct })),
            answer: (it.kind === "true_false"
              ? { truth: it.truth ?? false }
              : it.kind === "numeric"
                ? { value: it.value ?? 0, tolerance: it.tolerance ?? 0, tolerance_type: "absolute", unit: it.unit }
                : it.kind === "short_text"
                  ? { accepted: it.accepted }
                  : {}) as QuestionAnswer,
            explanation: it.explanation || null,
            position: qs.length + i,
          }));
          await repo.createMany("questions", rows);
          await questions.refetch();
          toast.success(`${rows.length} question${rows.length === 1 ? "" : "s"} added`);
        }}
      />
    </div>
  );
}

function QuestionDialog({ set, question, open, onClose, nextPosition }: { set: PracticeSet; question: Question | null; open: boolean; onClose: () => void; nextPosition: number }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{question ? "Edit question" : "Add question"}</DialogTitle>
          <DialogDescription>Write LaTeX between $…$ for equations. Questions with an answer key are graded automatically.</DialogDescription>
        </DialogHeader>
        {open ? <QuestionForm key={question?.id ?? "new"} set={set} question={question} onClose={onClose} nextPosition={nextPosition} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function QuestionForm({ set, question, onClose, nextPosition }: { set: PracticeSet; question: Question | null; onClose: () => void; nextPosition: number }) {
  const nodes = useEntities("knowledge_nodes");
  const m = useEntityMutations("questions", { created: "Question added", updated: "Question saved" });
  const [kind, setKind] = React.useState<QuestionKind>(question?.kind ?? "single_choice");
  const [prompt, setPrompt] = React.useState(question?.prompt ?? "");
  const [choices, setChoices] = React.useState<QuestionChoice[]>(
    question?.choices.length ? question.choices : [{ id: "a", text: "", correct: true }, { id: "b", text: "", correct: false }],
  );
  const [truth, setTruth] = React.useState(question?.answer.truth ?? true);
  const [value, setValue] = React.useState(question?.answer.value != null ? String(question.answer.value) : "");
  const [tolerance, setTolerance] = React.useState(question?.answer.tolerance != null ? String(question.answer.tolerance) : "0");
  const [tolType, setTolType] = React.useState<"absolute" | "relative">(question?.answer.tolerance_type ?? "absolute");
  const [unit, setUnit] = React.useState(question?.answer.unit ?? "");
  const [accepted, setAccepted] = React.useState((question?.answer.accepted ?? []).join("\n"));
  const [caseSensitive, setCaseSensitive] = React.useState(question?.answer.case_sensitive ?? false);
  const [model, setModel] = React.useState(question?.answer.model_answer ?? "");
  const [rubric, setRubric] = React.useState((question?.answer.rubric ?? []).join("\n"));
  const [explanation, setExplanation] = React.useState(question?.explanation ?? "");
  const [points, setPoints] = React.useState(String(question?.points ?? 1));
  const [node, setNode] = React.useState(question?.node_id ?? "none");
  const concepts = (nodes.data ?? []).filter((n) => !set.course_id || n.course_id === set.course_id);

  const problem = (() => {
    if (!prompt.trim()) return "Write the question.";
    if (kind === "single_choice" || kind === "multiple_choice") {
      const filled = choices.filter((c) => c.text.trim());
      if (filled.length < 2) return "Add at least two options.";
      const right = filled.filter((c) => c.correct).length;
      if (kind === "single_choice" && right !== 1) return "Mark exactly one option as correct.";
      if (kind === "multiple_choice" && right < 1) return "Mark at least one option as correct.";
    }
    if (kind === "numeric" && parseNumber(value) == null) return "Enter the correct numeric value.";
    if (kind === "short_text" && !accepted.trim()) return "Add at least one accepted answer.";
    return null;
  })();

  const save = async () => {
    if (problem) return;
    const answer: QuestionAnswer =
      kind === "true_false"
        ? { truth }
        : kind === "numeric"
          ? { value: parseNumber(value)!, tolerance: Math.max(0, parseNumber(tolerance) ?? 0), tolerance_type: tolType, unit: unit.trim() || null }
          : kind === "short_text"
            ? { accepted: accepted.split("\n").map((s) => s.trim()).filter(Boolean), case_sensitive: caseSensitive }
            : kind === "free_response"
              ? { model_answer: model.trim() || undefined, rubric: rubric.split("\n").map((s) => s.trim()).filter(Boolean) }
              : {};
    const patch = {
      kind,
      prompt,
      choices: kind === "single_choice" || kind === "multiple_choice" ? choices.filter((c) => c.text.trim()) : [],
      answer,
      explanation: explanation || null,
      points: Math.max(0.5, Number(points) || 1),
      node_id: node === "none" ? null : node,
    };
    if (question) await m.update.mutateAsync({ id: question.id, patch });
    else await m.create.mutateAsync({ ...patch, set_id: set.id, position: nextPosition });
    onClose();
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_100px]">
        <Field id="q-kind" label="Type">
          <Select value={kind} onValueChange={(v) => setKind(v as QuestionKind)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(KIND_LABEL) as QuestionKind[]).map((k) => (
                <SelectItem key={k} value={k}>
                  {KIND_LABEL[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="q-points" label="Points">
          <Input type="number" min={0.5} max={1000} step={0.5} value={points} onChange={(e) => setPoints(e.target.value)} className="tabular" />
        </Field>
      </div>
      <Field id="q-prompt" label="Question">
        <Textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} maxLength={8000} />
      </Field>

      {kind === "single_choice" || kind === "multiple_choice" ? (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-medium">Options (tick the correct {kind === "single_choice" ? "one" : "ones"})</legend>
          {choices.map((c, i) => (
            <div key={c.id} className="flex items-center gap-2">
              <Checkbox
                checked={c.correct}
                onCheckedChange={(v) => setChoices((cs) => cs.map((x, j) => (j === i ? { ...x, correct: v === true } : kind === "single_choice" && v === true ? { ...x, correct: false } : x)))}
                aria-label={`Option ${i + 1} is correct`}
              />
              <Input value={c.text} onChange={(e) => setChoices((cs) => cs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} aria-label={`Option ${i + 1}`} className="h-8 text-[13px]" maxLength={1000} />
              <Button type="button" variant="ghost" size="icon-xs" aria-label={`Remove option ${i + 1}`} onClick={() => setChoices((cs) => cs.filter((_, j) => j !== i))} disabled={choices.length <= 2}>
                <X />
              </Button>
            </div>
          ))}
          {choices.length < 12 ? (
            <Button type="button" size="sm" variant="ghost" className="w-fit" onClick={() => setChoices((cs) => [...cs, { id: nextChoiceId(cs), text: "", correct: false }])}>
              <Plus /> Add option
            </Button>
          ) : null}
        </fieldset>
      ) : null}

      {kind === "true_false" ? (
        <fieldset className="flex gap-4" aria-label="Correct answer">
          {[true, false].map((v) => (
            <label key={String(v)} className="flex items-center gap-2 text-[13.5px]">
              <input type="radio" name="truth" checked={truth === v} onChange={() => setTruth(v)} className="accent-[var(--primary)]" /> {v ? "True" : "False"}
            </label>
          ))}
        </fieldset>
      ) : null}

      {kind === "numeric" ? (
        <div className="grid gap-3 sm:grid-cols-4">
          <Field id="q-value" label="Correct value">
            <Input value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" className="font-mono" />
          </Field>
          <Field id="q-tol" label="Tolerance">
            <Input value={tolerance} onChange={(e) => setTolerance(e.target.value)} inputMode="decimal" className="font-mono" />
          </Field>
          <Field id="q-toltype" label="Tolerance is">
            <Select value={tolType} onValueChange={(v) => setTolType(v as typeof tolType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="absolute">Absolute (±)</SelectItem>
                <SelectItem value="relative">Relative (× value)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field id="q-unit" label="Unit" optional>
            <Input value={unit} onChange={(e) => setUnit(e.target.value)} className="font-mono" maxLength={40} />
          </Field>
        </div>
      ) : null}

      {kind === "short_text" ? (
        <div className="grid gap-2">
          <Field id="q-accepted" label="Accepted answers (one per line)" hint="Case, accents, extra spaces and a final full stop are ignored unless you tick case-sensitive.">
            <Textarea value={accepted} onChange={(e) => setAccepted(e.target.value)} rows={3} />
          </Field>
          <div className="flex items-center gap-2">
            <Checkbox id="q-case" checked={caseSensitive} onCheckedChange={(v) => setCaseSensitive(v === true)} />
            <Label htmlFor="q-case" className="font-normal">
              Case-sensitive (e.g. chemical formulas)
            </Label>
          </div>
        </div>
      ) : null}

      {kind === "free_response" ? (
        <>
          <Field id="q-model" label="Model answer" optional hint="Shown after answering, and used for self-assessment or an AI estimate.">
            <Textarea value={model} onChange={(e) => setModel(e.target.value)} rows={3} maxLength={8000} />
          </Field>
          <Field id="q-rubric" label="Rubric points (one per line)" optional>
            <Textarea value={rubric} onChange={(e) => setRubric(e.target.value)} rows={3} />
          </Field>
        </>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="q-node" label="Concept" optional hint="Feeds the knowledge map">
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
      </div>
      <Field id="q-expl" label="Explanation" optional hint="Shown after answering">
        <Textarea value={explanation} onChange={(e) => setExplanation(e.target.value)} rows={2} maxLength={8000} />
      </Field>
      {problem ? <p className="text-[12.5px] text-warning">{problem}</p> : null}
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={Boolean(problem)}>
          {question ? "Save" : "Add question"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function nextChoiceId(cs: QuestionChoice[]): string {
  for (let i = 0; i < 26; i++) {
    const id = String.fromCharCode(97 + i);
    if (!cs.some((c) => c.id === id)) return id;
  }
  return `x${cs.length}`;
}
