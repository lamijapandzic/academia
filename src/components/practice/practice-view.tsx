"use client";

import * as React from "react";
import Link from "next/link";
import { FileQuestion, MoreHorizontal, Pencil, Plus, Timer, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CourseDot } from "@/components/academic/course-dot";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import type { PracticeSet } from "@/lib/domain/types";
import { formatRelative } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";

export function PracticeView({ courseId, embedded }: { courseId?: string; embedded?: boolean }) {
  const ws = useWorkspace();
  const sets = useEntities("practice_sets");
  const questions = useEntities("questions");
  const attempts = useEntities("test_attempts");
  const m = useEntityMutations("practice_sets", { removed: "Practice set deleted" });
  const [editing, setEditing] = React.useState<PracticeSet | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<PracticeSet | null>(null);
  const list = (sets.data ?? []).filter((s) => !courseId || s.course_id === courseId).sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  return (
    <div className="grid gap-6">
      {embedded ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-muted-foreground">Practice sets and mock exams for this course.</p>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> New set
          </Button>
        </div>
      ) : (
        <PageHeader
          title="Practice Center"
          description="Write or generate practice questions, then practise with instant feedback or sit a timed mock exam. Answers with a key are graded exactly; open answers are self-assessed or get a labelled AI estimate."
          actions={
            <Button onClick={() => setEditing("new")}>
              <Plus /> New set
            </Button>
          }
        />
      )}
      {sets.isPending ? (
        <Skeleton className="h-40" />
      ) : !list.length ? (
        <EmptyState icon={FileQuestion} title="No practice sets yet" description="Create a set and add questions — or generate them from your notes." action={<Button onClick={() => setEditing("new")}>New set</Button>} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Practice sets">
          {list.map((s) => {
            const n = (questions.data ?? []).filter((q) => q.set_id === s.id).length;
            const tries = (attempts.data ?? []).filter((a) => a.set_id === s.id && a.finished_at).sort((a, b) => b.started_at.localeCompare(a.started_at));
            const last = tries[0];
            const course = ws.courses.find((c) => c.id === s.course_id);
            return (
              <li key={s.id} className="grid gap-2.5 rounded-lg border border-border bg-surface p-4">
                <div className="flex items-start gap-2">
                  <Link href={`/practice/${s.id}`} className="min-w-0 flex-1 text-[15px] font-medium hover:underline">
                    {s.title}
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${s.title}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setEditing(s)}>
                        <Pencil /> Edit set
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-danger" onSelect={() => setDeleting(s)}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {course ? (
                  <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <CourseDot color={course.color} /> {course.name}
                  </p>
                ) : null}
                <p className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted-foreground">
                  <span className="tabular">{n} question{n === 1 ? "" : "s"}</span>
                  {s.time_limit_minutes ? (
                    <Badge variant="outline">
                      <Timer className="size-3" /> {s.time_limit_minutes} min mock
                    </Badge>
                  ) : null}
                  {last ? (
                    <span>
                      Last: <span className="font-mono text-foreground tabular">{last.max_points ? `${Math.round(((last.score_points ?? 0) / last.max_points) * 100)}%` : "—"}</span> · {formatRelative(last.finished_at!)}
                    </span>
                  ) : null}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      <SetDialog set={editing === "new" ? null : editing} open={editing != null} onClose={() => setEditing(null)} defaultCourseId={courseId ?? null} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        destructive
        title={`Delete “${deleting?.title ?? ""}”?`}
        description="The set, its questions and all attempts are deleted. Mistakes you logged from it are kept."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleting) await m.remove.mutateAsync(deleting.id);
        }}
      />
    </div>
  );
}

export function SetDialog({ set, open, onClose, defaultCourseId }: { set: PracticeSet | null; open: boolean; onClose: () => void; defaultCourseId: string | null }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{set ? "Edit practice set" : "New practice set"}</DialogTitle>
          <DialogDescription>Add a time limit to use the set as a mock exam.</DialogDescription>
        </DialogHeader>
        {open ? <SetForm key={set?.id ?? "new"} set={set} onClose={onClose} defaultCourseId={defaultCourseId} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function SetForm({ set, onClose, defaultCourseId }: { set: PracticeSet | null; onClose: () => void; defaultCourseId: string | null }) {
  const ws = useWorkspace();
  const m = useEntityMutations("practice_sets", { created: "Practice set created", updated: "Saved" });
  const [title, setTitle] = React.useState(set?.title ?? "");
  const [description, setDescription] = React.useState(set?.description ?? "");
  const [course, setCourse] = React.useState(set?.course_id ?? defaultCourseId ?? "none");
  const [limit, setLimit] = React.useState(set?.time_limit_minutes ? String(set.time_limit_minutes) : "");
  const [pass, setPass] = React.useState(set?.pass_percent != null ? String(set.pass_percent) : "");
  const [shuffle, setShuffle] = React.useState(set?.shuffle ?? true);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const patch = {
          title,
          description: description || null,
          course_id: course === "none" ? null : course,
          time_limit_minutes: limit ? Number(limit) : null,
          pass_percent: pass ? Number(pass) : null,
          shuffle,
        };
        if (set) await m.update.mutateAsync({ id: set.id, patch });
        else await m.create.mutateAsync(patch);
        onClose();
      }}
    >
      <Field id="ps-title" label="Title">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} placeholder="e.g. Midterm 2025 past paper" />
      </Field>
      <Field id="ps-course" label="Course" optional>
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ps-limit" label="Mock exam time limit (minutes)" optional>
          <Input type="number" min={1} max={600} value={limit} onChange={(e) => setLimit(e.target.value)} className="tabular" />
        </Field>
        <Field id="ps-pass" label="Pass mark (%)" optional>
          <Input type="number" min={0} max={100} value={pass} onChange={(e) => setPass(e.target.value)} className="tabular" />
        </Field>
      </div>
      <div className="flex items-center gap-2">
        <Switch id="ps-shuffle" checked={shuffle} onCheckedChange={setShuffle} />
        <Label htmlFor="ps-shuffle" className="font-normal">
          Shuffle question order in mock exams
        </Label>
      </div>
      <Field id="ps-desc" label="Description" optional>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={2000} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{set ? "Save" : "Create set"}</Button>
      </DialogFooter>
    </form>
  );
}
