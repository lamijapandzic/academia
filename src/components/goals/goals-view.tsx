"use client";

import * as React from "react";
import { Archive, Check, MoreHorizontal, Pencil, Plus, RotateCcw, Target, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useEntities, useEntityMutations, errorMessage } from "@/lib/data/hooks";
import { GOAL_TYPE_META, goalProgress, type GoalContext, type GoalProgress } from "@/lib/domain/goals";
import { passedCredits, semesterGpa } from "@/lib/domain/grade-summary";
import { isDone } from "@/lib/domain/tasks";
import { daysBetween } from "@/lib/domain/time";
import { validateEntity, type EntityInput } from "@/lib/domain/schemas";
import { GOAL_TYPES, type AcademicGoal, type GoalMilestone, type GoalType } from "@/lib/domain/types";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import { useGradeBook } from "@/lib/workspace/use-grade-book";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

/** Context that measures goals from the student's actual records. */
export function useGoalContext(): GoalContext {
  const book = useGradeBook();
  const tasks = useEntities("tasks");
  const ws = useWorkspace();
  return React.useMemo<GoalContext>(
    () => ({
      coursePercent: (id) => book.summaryFor(id)?.display_percent ?? null,
      gpa: (semesterId) => {
        if (!semesterId) return book.cumulative.gpa ?? book.cumulative.unweighted;
        const sem = ws.semesters.find((s) => s.id === semesterId);
        if (!sem) return null;
        const g = semesterGpa(sem, book.summaries).gpa;
        return g.gpa ?? g.unweighted;
      },
      taskCounts: ({ courseId, semesterId }) => {
        const courseIds = semesterId ? new Set(ws.courses.filter((c) => c.semester_id === semesterId).map((c) => c.id)) : null;
        const scoped = (tasks.data ?? []).filter((t) => (courseId ? t.course_id === courseId : courseIds ? t.course_id != null && courseIds.has(t.course_id) : true));
        return { done: scoped.filter(isDone).length, total: scoped.length };
      },
      passedCredits: (semesterId) => passedCredits(book.summaries, semesterId),
    }),
    [book, tasks.data, ws.semesters, ws.courses],
  );
}

export function GoalsView() {
  const ws = useWorkspace();
  const goals = useEntities("academic_goals");
  const ctx = useGoalContext();
  const m = useEntityMutations("academic_goals");
  const [dialog, setDialog] = React.useState<{ open: boolean; goal: AcademicGoal | null }>({ open: false, goal: null });
  const [toDelete, setToDelete] = React.useState<AcademicGoal | null>(null);

  const active = (goals.data ?? []).filter((g) => g.status === "active");
  const history = (goals.data ?? []).filter((g) => g.status !== "active");

  return (
    <>
      <PageHeader
        title="Goals"
        description="Set academic goals and watch them move with your actual results. No streaks, no guilt — just a clear view of where you stand."
        actions={
          <Button size="sm" onClick={() => setDialog({ open: true, goal: null })}>
            <Plus /> New goal
          </Button>
        }
      />
      {goals.isPending ? (
        <Skeleton className="h-64" />
      ) : active.length + history.length === 0 ? (
        <EmptyState
          icon={Target}
          title="No goals yet"
          description="Try a target grade for a course you care about, a semester GPA, or an exam-preparation plan with milestones."
          action={<Button onClick={() => setDialog({ open: true, goal: null })}>Create a goal</Button>}
        />
      ) : (
        <div className="grid gap-8">
          <ul className="grid gap-3 lg:grid-cols-2">
            {active.map((g) => (
              <GoalCard key={g.id} goal={g} progress={goalProgress(g, ctx)} today={ws.clock.date} onEdit={() => setDialog({ open: true, goal: g })} onDelete={() => setToDelete(g)} />
            ))}
          </ul>
          {history.length ? (
            <section aria-labelledby="goal-history" className="grid gap-2">
              <h2 id="goal-history" className="text-[13px] font-medium">
                History
              </h2>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                {history.map((g) => (
                  <li key={g.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    {g.status === "achieved" ? <Check className="size-4 text-success" /> : <Archive className="size-4 text-muted-foreground" />}
                    <span className="flex-1 truncate">{g.title}</span>
                    <span className="text-[12px] text-muted-foreground">{g.status === "achieved" ? "Achieved" : "Archived"} · {formatDate(g.updated_at.slice(0, 10), { day: "numeric", month: "short", year: "numeric" })}</span>
                    <Button variant="ghost" size="icon-xs" aria-label={`Reactivate ${g.title}`} onClick={() => m.update.mutate({ id: g.id, patch: { status: "active" } })}>
                      <RotateCcw />
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
      <GoalDialog open={dialog.open} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))} goal={dialog.goal} />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        destructive
        title="Delete this goal?"
        description="Archive it instead if you want to keep it in your history."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (toDelete) await m.remove.mutateAsync(toDelete.id);
        }}
      />
    </>
  );
}

function formatGoalValue(type: GoalType, v: number | null): string {
  if (v == null) return "—";
  const unit = GOAL_TYPE_META[type].unit;
  if (unit === "%") return formatPercent(v);
  if (unit === "GPA") return formatNumber(v);
  return `${formatNumber(v, 1)}${unit ? ` ${unit}` : ""}`;
}

function GoalCard({ goal, progress, today, onEdit, onDelete }: { goal: AcademicGoal; progress: GoalProgress; today: string; onEdit: () => void; onDelete: () => void }) {
  const m = useEntityMutations("academic_goals");
  const ws = useWorkspace();
  const meta = GOAL_TYPE_META[goal.type];
  const course = goal.course_id ? ws.courses.find((c) => c.id === goal.course_id) : null;
  const days = goal.deadline ? daysBetween(today, goal.deadline) : null;
  const [manual, setManual] = React.useState(goal.manual_progress?.toString() ?? "");
  const setMilestones = (milestones: GoalMilestone[]) => m.update.mutate({ id: goal.id, patch: { milestones } });

  return (
    <li className="grid content-start gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[14px] font-medium">{goal.title}</p>
          <p className="text-[12px] text-muted-foreground">
            {meta.label}
            {course ? ` · ${course.name}` : ""}
            {days != null ? ` · ${days > 0 ? `${days} day${days === 1 ? "" : "s"} left` : days === 0 ? "due today" : "deadline passed"}` : ""}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${goal.title}`}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => m.update.mutate({ id: goal.id, patch: { status: "achieved" } })}>
              <Check /> Mark achieved
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => m.update.mutate({ id: goal.id, patch: { status: "archived" } })}>
              <Archive /> Archive
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={onDelete}>
              <Trash2 /> Delete…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="grid gap-1.5">
        <div className="flex items-baseline justify-between text-[12.5px]">
          <span className="font-mono tabular">
            {progress.source === "milestones" ? `${goal.milestones.filter((x) => x.done).length}/${goal.milestones.length} milestones` : `${formatGoalValue(goal.type, progress.current)} of ${formatGoalValue(goal.type, progress.target)}`}
          </span>
          {progress.achieved ? <Badge variant="success">Reached</Badge> : progress.percent != null ? <span className="font-mono text-muted-foreground tabular">{Math.round(progress.percent)}%</span> : null}
        </div>
        <Progress value={progress.percent ?? 0} aria-label={`${goal.title} progress`} indicatorClassName={progress.achieved ? "bg-success" : undefined} />
        <p className="text-[11.5px] text-subtle-foreground">{progress.source === "computed" ? (progress.current == null ? "Not enough data yet to measure this goal." : meta.description) : meta.description}</p>
      </div>

      {meta.measured === "manual" && goal.milestones.length === 0 ? (
        <form
          className="flex items-center gap-2 text-[13px]"
          onSubmit={(e) => {
            e.preventDefault();
            m.update.mutate({ id: goal.id, patch: { manual_progress: manual === "" ? null : Number(manual) } });
          }}
        >
          <label htmlFor={`manual-${goal.id}`} className="text-muted-foreground">
            Current value
          </label>
          <Input id={`manual-${goal.id}`} type="number" min={0} step="any" value={manual} onChange={(e) => setManual(e.target.value)} className="h-8 w-24 tabular" />
          <Button type="submit" size="sm" variant="secondary">
            Update
          </Button>
        </form>
      ) : null}

      {goal.milestones.length ? (
        <ul className="grid gap-2">
          {goal.milestones.map((ms) => (
            <li key={ms.id} className="flex items-center gap-2 text-[13px]">
              <Checkbox id={`ms-${goal.id}-${ms.id}`} checked={ms.done} onCheckedChange={(v) => setMilestones(goal.milestones.map((x) => (x.id === ms.id ? { ...x, done: v === true } : x)))} />
              <label htmlFor={`ms-${goal.id}-${ms.id}`} className={cn(ms.done && "text-subtle-foreground line-through")}>
                {ms.title}
              </label>
            </li>
          ))}
        </ul>
      ) : null}
      {goal.notes ? <p className="border-t border-border pt-2 text-[12.5px] whitespace-pre-line text-muted-foreground">{goal.notes}</p> : null}
    </li>
  );
}

function GoalDialog({ open, onOpenChange, goal }: { open: boolean; onOpenChange: (o: boolean) => void; goal: AcademicGoal | null }) {
  const ws = useWorkspace();
  const m = useEntityMutations("academic_goals", { created: "Goal created", updated: "Goal saved" });
  const blank = React.useMemo(
    () => ({
      type: "target_course_grade" as GoalType,
      title: "",
      course_id: ws.semesterCourses[0]?.id ?? null,
      semester_id: ws.currentSemester?.id ?? null,
      target_value: "70",
      deadline: ws.currentSemester?.end_date ?? "",
      milestones: [] as GoalMilestone[],
      notes: "",
    }),
    [ws.semesterCourses, ws.currentSemester],
  );
  const init = React.useMemo(
    () => (goal ? { type: goal.type, title: goal.title, course_id: goal.course_id, semester_id: goal.semester_id, target_value: goal.target_value?.toString() ?? "", deadline: goal.deadline ?? "", milestones: goal.milestones, notes: goal.notes ?? "" } : blank),
    [goal, blank],
  );
  const [v, setV] = React.useState(init);
  const [prev, setPrev] = React.useState(init);
  const [error, setError] = React.useState<string | null>(null);
  const [newMilestone, setNewMilestone] = React.useState("");
  if (prev !== init) {
    setPrev(init);
    setV(init);
    setError(null);
  }
  const meta = GOAL_TYPE_META[v.type];
  const needsCourse = v.type === "target_course_grade" || v.type === "course_mastery";
  const needsTarget = meta.measured !== "milestones";
  const set = (p: Partial<typeof v>) => setV((x) => ({ ...x, ...p }));

  const suggestTitle = () => {
    const course = ws.courses.find((c) => c.id === v.course_id);
    switch (v.type) {
      case "target_course_grade":
        return course ? `${v.target_value || 70}% in ${course.name}` : "";
      case "target_gpa":
        return `GPA of ${v.target_value || "…"}`;
      case "weekly_study_hours":
        return `Study ${v.target_value || "…"} hours a week`;
      case "credit_completion":
        return `Complete ${v.target_value || "…"} credits`;
      default:
        return "";
    }
  };

  const save = async () => {
    try {
      const input = {
        type: v.type,
        title: v.title.trim() || suggestTitle(),
        course_id: needsCourse || v.type === "assignment_completion" || v.type === "exam_preparation" ? v.course_id : null,
        semester_id: v.semester_id,
        target_value: needsTarget && v.target_value !== "" ? Number(v.target_value) : null,
        deadline: v.deadline || null,
        milestones: v.milestones,
        notes: v.notes,
      } as EntityInput<"academic_goals">;
      validateEntity("academic_goals", input);
      if (goal) await m.update.mutateAsync({ id: goal.id, patch: input });
      else await m.create.mutateAsync(input);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{goal ? "Edit goal" : "New goal"}</DialogTitle>
          <DialogDescription>{meta.description}</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {error ? (
            <p role="alert" className="rounded-md border border-danger/25 bg-danger/8 px-3 py-2 text-[13px] text-danger">
              {error}
            </p>
          ) : null}
          <Field id="goal-type" label="Type">
            <Select value={v.type} onValueChange={(t) => set({ type: t as GoalType, target_value: t === "target_gpa" ? "3.5" : t === "target_course_grade" ? "70" : t === "assignment_completion" ? "100" : "" })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GOAL_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {GOAL_TYPE_META[t].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {needsCourse || v.type === "assignment_completion" || v.type === "exam_preparation" ? (
            <Field id="goal-course" label="Course" optional={!needsCourse}>
              <Select value={v.course_id ?? "none"} onValueChange={(c) => set({ course_id: c === "none" ? null : c })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {!needsCourse ? <SelectItem value="none">Whole semester</SelectItem> : null}
                  {ws.courses.filter((c) => !c.is_archived).map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          {v.type === "target_gpa" || v.type === "credit_completion" || v.type === "assignment_completion" ? (
            <Field id="goal-semester" label="Semester">
              <Select value={v.semester_id ?? "all"} onValueChange={(s) => set({ semester_id: s === "all" ? null : s })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All semesters (cumulative)</SelectItem>
                  {ws.semesters.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          <div className="grid grid-cols-2 gap-4">
            {needsTarget ? (
              <Field id="goal-target" label={`Target${meta.unit ? ` (${meta.unit})` : ""}`}>
                <Input type="number" min={0} step="any" className="tabular" value={v.target_value} onChange={(e) => set({ target_value: e.target.value })} />
              </Field>
            ) : null}
            <Field id="goal-deadline" label="Deadline" optional>
              <Input type="date" value={v.deadline} onChange={(e) => set({ deadline: e.target.value })} />
            </Field>
          </div>
          <Field id="goal-title" label="Title">
            <Input value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder={suggestTitle() || "What do you want to achieve?"} maxLength={160} />
          </Field>
          <div className="grid gap-2">
            <p className="text-[13px] font-medium">Milestones</p>
            {v.milestones.map((ms) => (
              <div key={ms.id} className="flex items-center gap-2 text-[13px]">
                <span className="flex-1">{ms.title}</span>
                <Button variant="ghost" size="icon-xs" aria-label={`Remove milestone ${ms.title}`} onClick={() => set({ milestones: v.milestones.filter((x) => x.id !== ms.id) })}>
                  <X />
                </Button>
              </div>
            ))}
            <div className="flex gap-2">
              <Input value={newMilestone} onChange={(e) => setNewMilestone(e.target.value)} placeholder="Add a milestone" className="h-8" aria-label="New milestone" maxLength={160} />
              <Button
                variant="secondary"
                size="icon-sm"
                aria-label="Add milestone"
                disabled={!newMilestone.trim() || v.milestones.length >= 50}
                onClick={() => {
                  set({ milestones: [...v.milestones, { id: Math.random().toString(36).slice(2, 10), title: newMilestone.trim(), done: false }] });
                  setNewMilestone("");
                }}
              >
                <Plus />
              </Button>
            </div>
          </div>
          <Field id="goal-notes" label="Notes and weekly reflections" optional>
            <Textarea rows={3} value={v.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Why this matters, what's working, what to change next week…" />
          </Field>
          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={m.create.isPending || m.update.isPending}>
              {goal ? "Save" : "Create goal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
