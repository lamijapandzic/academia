"use client";

import * as React from "react";
import { CheckCircle2, ExternalLink, GitBranch, ListPlus, Plus, Trash2, X } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CourseDot } from "@/components/academic/course-dot";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { blockers, isDone, TASK_TEMPLATES, taskProgress, wouldCreateCycle } from "@/lib/domain/tasks";
import { TASK_PRIORITIES, TASK_STATUSES, type Task } from "@/lib/domain/types";
import { PRIORITY_LABEL, STATUS_LABEL } from "./task-labels";
import { useTaskActions } from "./use-task-actions";

export function TaskSheet({ taskId, onOpenChange }: { taskId: string | null; onOpenChange: (open: boolean) => void }) {
  const tasks = useEntities("tasks");
  const task = tasks.data?.find((t) => t.id === taskId) ?? null;
  return (
    <Sheet open={Boolean(taskId)} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[min(520px,100vw)] overflow-y-auto scrollbar-thin">
        {task ? <TaskEditor key={task.id} task={task} allTasks={tasks.data ?? []} onDeleted={() => onOpenChange(false)} /> : <SheetTitle className="sr-only">Task</SheetTitle>}
      </SheetContent>
    </Sheet>
  );
}

function TaskEditor({ task, allTasks, onDeleted }: { task: Task; allTasks: Task[]; onDeleted: () => void }) {
  const ws = useWorkspace();
  const actions = useTaskActions();
  const subtasks = useEntities("subtasks");
  const deps = useEntities("task_dependencies");
  const assessments = useEntities("assessments");
  const subM = useEntityMutations("subtasks");
  const depM = useEntityMutations("task_dependencies");
  const [title, setTitle] = React.useState(task.title);
  const [description, setDescription] = React.useState(task.description ?? "");
  const [url, setUrl] = React.useState(task.submission_url ?? "");
  const [tagDraft, setTagDraft] = React.useState("");
  const [newStep, setNewStep] = React.useState("");
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const patch = (p: Partial<Task>) => actions.update.mutate({ id: task.id, patch: p as never });
  const steps = (subtasks.data ?? []).filter((s) => s.task_id === task.id).sort((a, b) => a.position - b.position);
  const myDeps = (deps.data ?? []).filter((d) => d.task_id === task.id);
  const blocking = blockers(task.id, deps.data ?? [], allTasks);
  const progress = taskProgress(task, steps);
  const [dragProgress, setDragProgress] = React.useState<number | null>(null);
  const courses = ws.courses.filter((c) => !c.is_archived);
  const courseAssessments = (assessments.data ?? []).filter((a) => a.course_id === task.course_id);
  const candidates = allTasks.filter((t) => t.id !== task.id && !myDeps.some((d) => d.depends_on_task_id === t.id) && !wouldCreateCycle(deps.data ?? [], task.id, t.id));

  const addSteps = (titles: string[]) =>
    subM.createMany.mutate(titles.map((t, i) => ({ task_id: task.id, title: t, position: steps.length + i })));

  return (
    <div className="grid gap-6 p-5 pt-12">
      <div className="grid gap-2">
        <SheetTitle className="sr-only">{task.title}</SheetTitle>
        <SheetDescription className="sr-only">Edit task details. Changes save automatically.</SheetDescription>
        <div className="flex items-start gap-3">
          <Checkbox checked={isDone(task)} onCheckedChange={() => void actions.toggleDone(task)} aria-label={isDone(task) ? "Mark as not done" : "Mark as done"} className="mt-1.5 size-5 rounded-full" />
          <Textarea
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => title.trim() && title !== task.title && patch({ title: title.trim() })}
            rows={1}
            aria-label="Task title"
            className="min-h-0 resize-none border-transparent bg-transparent px-0 py-0 text-[18px] font-semibold tracking-[-0.01em] shadow-none focus-visible:border-transparent focus-visible:ring-0"
          />
        </div>
        {blocking.length ? (
          <p className="flex items-center gap-1.5 text-[12.5px] text-warning">
            <GitBranch className="size-3.5" /> Waiting on: {blocking.map((b) => b.title).join(", ")}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Field id="task-status" label="Status">
          <Select value={task.status} onValueChange={(v) => void actions.setStatus(task, v as Task["status"])}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="task-priority" label="Priority">
          <Select value={task.priority} onValueChange={(v) => patch({ priority: v as Task["priority"] })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="task-course" label="Course">
          <Select value={task.course_id ?? "none"} onValueChange={(v) => patch({ course_id: v === "none" ? null : v, assessment_id: null })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No course (inbox)</SelectItem>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  <span className="flex items-center gap-2">
                    <CourseDot color={c.color} /> {c.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="task-assessment" label="Linked assessment">
          <Select value={task.assessment_id ?? "none"} onValueChange={(v) => patch({ assessment_id: v === "none" ? null : v })} disabled={!task.course_id}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              {courseAssessments.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="task-due" label="Due date">
          <Input type="date" value={task.due_date ?? ""} onChange={(e) => patch({ due_date: e.target.value || null })} />
        </Field>
        <Field id="task-time" label="Due time">
          <Input type="time" className="tabular" value={task.due_time ?? ""} onChange={(e) => patch({ due_time: e.target.value || null })} disabled={!task.due_date} />
        </Field>
        <Field id="task-estimate" label="Estimated (min)">
          <Input type="number" min={0} className="tabular" defaultValue={task.estimated_minutes ?? ""} onBlur={(e) => patch({ estimated_minutes: e.target.value === "" ? null : Math.round(Number(e.target.value)) })} />
        </Field>
        <Field id="task-actual" label="Actual (min)">
          <Input type="number" min={0} className="tabular" defaultValue={task.actual_minutes ?? ""} onBlur={(e) => patch({ actual_minutes: e.target.value === "" ? null : Math.round(Number(e.target.value)) })} />
        </Field>
        <Field id="task-recurrence" label="Repeats">
          <Select value={task.recurrence} onValueChange={(v) => patch({ recurrence: v as Task["recurrence"] })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Doesn&apos;t repeat</SelectItem>
              <SelectItem value="daily">Daily</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="grid gap-2">
        <div className="flex items-center justify-between text-[13px]">
          <span className="font-medium">Progress</span>
          <span className="font-mono tabular">{dragProgress ?? progress}%</span>
        </div>
        <Slider aria-label="Completion percentage" min={0} max={100} step={5} value={[dragProgress ?? progress]}
          onValueChange={([v]) => setDragProgress(v ?? 0)}
          onValueCommit={([v]) => {
            setDragProgress(null);
            patch({ progress: v ?? 0 });
          }} disabled={isDone(task)} />
        <p className="text-[11.5px] text-muted-foreground">
          {task.progress != null ? (
            <>
              Set manually.{" "}
              <button type="button" className="underline-offset-2 hover:underline" onClick={() => patch({ progress: null })}>
                Use {steps.length ? "subtasks" : "status"} instead
              </button>
            </>
          ) : steps.length ? (
            "Calculated from subtasks."
          ) : (
            "Drag to set, or add subtasks to calculate it."
          )}
        </p>
      </div>

      <section className="grid gap-2" aria-labelledby="subtasks-h">
        <div className="flex items-center justify-between">
          <h3 id="subtasks-h" className="text-[13px] font-medium">
            Subtasks{" "}
            {steps.length ? (
              <span className="font-mono text-[12px] font-normal text-muted-foreground tabular">
                {steps.filter((s) => s.done).length}/{steps.length}
              </span>
            ) : null}
          </h3>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm">
                <ListPlus /> Add steps
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel>Break it down with a template</DropdownMenuLabel>
              {TASK_TEMPLATES.map((t) => (
                <DropdownMenuItem key={t.id} onSelect={() => addSteps(t.steps)}>
                  {t.label} <span className="ml-auto text-[11px] text-subtle-foreground">{t.steps.length} steps</span>
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem disabled>AI breakdown · Phase 4</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <ul className="grid gap-px">
          {steps.map((s) => (
            <li key={s.id} className="group flex items-center gap-2.5 rounded-md px-1.5 py-1 hover:bg-surface-2">
              <Checkbox checked={s.done} onCheckedChange={(v) => subM.update.mutate({ id: s.id, patch: { done: v === true } })} aria-label={`Mark "${s.title}" ${s.done ? "not done" : "done"}`} />
              <span className={`flex-1 text-[13px] ${s.done ? "text-subtle-foreground line-through" : ""}`}>{s.title}</span>
              <button type="button" aria-label={`Delete subtask ${s.title}`} onClick={() => subM.remove.mutate(s.id)} className="rounded-sm p-1 text-subtle-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 max-md:opacity-100">
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newStep.trim()) return;
            addSteps([newStep.trim()]);
            setNewStep("");
          }}
        >
          <Input value={newStep} onChange={(e) => setNewStep(e.target.value)} placeholder="Add a subtask" className="h-8" aria-label="New subtask" maxLength={200} />
          <Button type="submit" variant="secondary" size="icon-sm" aria-label="Add subtask" disabled={!newStep.trim()}>
            <Plus />
          </Button>
        </form>
      </section>

      <Field id="task-description" label="Notes">
        <Textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} onBlur={() => description !== (task.description ?? "") && patch({ description })} placeholder="Instructions, links, thoughts…" />
      </Field>

      <section className="grid gap-2" aria-labelledby="deps-h">
        <h3 id="deps-h" className="text-[13px] font-medium">
          Depends on
        </h3>
        {myDeps.length === 0 ? <p className="text-[12.5px] text-muted-foreground">Nothing — this task can start any time.</p> : null}
        <ul className="grid gap-1">
          {myDeps.map((d) => {
            const t = allTasks.find((x) => x.id === d.depends_on_task_id);
            return (
              <li key={d.id} className="flex items-center gap-2 text-[13px]">
                {t && isDone(t) ? <CheckCircle2 className="size-3.5 text-success" /> : <GitBranch className="size-3.5 text-muted-foreground" />}
                <span className="flex-1 truncate">{t?.title ?? "Deleted task"}</span>
                <Button variant="ghost" size="icon-xs" aria-label="Remove dependency" onClick={() => depM.remove.mutate(d.id)}>
                  <X />
                </Button>
              </li>
            );
          })}
        </ul>
        {candidates.length ? (
          <Select value="" onValueChange={(id) => depM.create.mutate({ task_id: task.id, depends_on_task_id: id })}>
            <SelectTrigger className="h-8 text-[13px]" aria-label="Add a task this depends on">
              <SelectValue placeholder="Add a task this depends on…" />
            </SelectTrigger>
            <SelectContent>
              {candidates.slice(0, 50).map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </section>

      <section className="grid gap-2" aria-labelledby="tags-h">
        <h3 id="tags-h" className="text-[13px] font-medium">
          Tags
        </h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {task.tags.map((t) => (
            <span key={t} className="inline-flex h-6 items-center gap-1 rounded-full border border-border bg-surface-2 pr-1 pl-2.5 text-[12px]">
              #{t}
              <button type="button" aria-label={`Remove tag ${t}`} onClick={() => patch({ tags: task.tags.filter((x) => x !== t) })} className="rounded-full p-0.5 hover:bg-border">
                <X className="size-3" />
              </button>
            </span>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const t = tagDraft.trim().replace(/^#/, "");
              if (t && !task.tags.includes(t)) patch({ tags: [...task.tags, t].slice(0, 20) });
              setTagDraft("");
            }}
          >
            <Input value={tagDraft} onChange={(e) => setTagDraft(e.target.value)} placeholder="Add tag" className="h-7 w-28 text-[12px]" aria-label="Add tag" maxLength={40} />
          </form>
        </div>
      </section>

      <section className="grid gap-2" aria-labelledby="sub-h">
        <h3 id="sub-h" className="text-[13px] font-medium">
          Submission
        </h3>
        <div className="flex gap-2">
          <Input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onBlur={() => url !== (task.submission_url ?? "") && patch({ submission_url: url.trim() || null })}
            placeholder="https://… link to the submission portal"
            aria-label="Submission link"
          />
          {task.submission_url ? (
            <Button asChild variant="secondary" size="icon" aria-label="Open submission link">
              <a href={task.submission_url} target="_blank" rel="noopener noreferrer">
                <ExternalLink />
              </a>
            </Button>
          ) : null}
        </div>
        {task.status !== "submitted" ? (
          <Button variant="secondary" size="sm" className="w-fit" onClick={() => void actions.setStatus(task, "submitted")}>
            Mark as submitted
          </Button>
        ) : (
          <p className="text-[12.5px] text-success">Submitted{task.completed_at ? ` on ${new Date(task.completed_at).toLocaleDateString()}` : ""}.</p>
        )}
      </section>

      <div className="border-t border-border pt-4">
        <Button variant="danger-ghost" size="sm" onClick={() => setConfirmDelete(true)}>
          <Trash2 /> Delete task
        </Button>
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        destructive
        title="Delete this task?"
        description="The task, its subtasks and dependencies will be deleted."
        confirmLabel="Delete"
        onConfirm={async () => {
          await actions.remove.mutateAsync(task.id);
          onDeleted();
        }}
      />
    </div>
  );
}
