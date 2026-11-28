"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Archive, ArchiveRestore, CalendarRange, Check, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SemesterDialog } from "@/components/academic/semester-dialog";
import { useShell } from "@/components/shell/shell-context";
import { qk, useAcademicYears, useRepoMutation, useUpdatePreferences } from "@/lib/data/hooks";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { creditSummary, semesterProgress } from "@/lib/domain/academic";
import { academicYearInputSchema, type AcademicYearInput, type AcademicYearValues } from "@/lib/domain/schemas";
import type { AcademicYear, Semester } from "@/lib/domain/types";
import { formatDateRange } from "@/lib/format";

export function SemestersView() {
  const ws = useWorkspace();
  const shell = useShell();
  const years = useAcademicYears();
  const [yearDialog, setYearDialog] = React.useState(false);
  const [yearToDelete, setYearToDelete] = React.useState<AcademicYear | null>(null);
  const removeYear = useRepoMutation((repo, id: string) => repo.deleteAcademicYear(id), { invalidate: [qk.academicYears, qk.semesters], success: "Academic year removed" });

  const active = ws.semesters.filter((s) => !s.is_archived);
  const groups: { year: AcademicYear | null; semesters: Semester[] }[] = [
    ...(years.data ?? []).map((y) => ({ year: y, semesters: active.filter((s) => s.academic_year_id === y.id) })),
    { year: null, semesters: active.filter((s) => !s.academic_year_id || !(years.data ?? []).some((y) => y.id === s.academic_year_id)) },
  ].filter((g) => g.year || g.semesters.length);

  return (
    <>
      <PageHeader
        title="Semesters"
        description="Organise your degree into academic years and semesters. Archived semesters keep their history."
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => setYearDialog(true)}>
              <Plus /> Academic year
            </Button>
            <Button size="sm" onClick={shell.openSemesterDialog}>
              <Plus /> Semester
            </Button>
          </>
        }
      />
      {active.length === 0 && (years.data?.length ?? 0) === 0 ? (
        <EmptyState icon={CalendarRange} title="No semesters yet" description="Create the semester you're in now. You can add past semesters later." action={<Button onClick={shell.openSemesterDialog}>New semester</Button>} />
      ) : (
        <div className="grid gap-8">
          {groups.map((g) => (
            <section key={g.year?.id ?? "none"} className="grid gap-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-medium">
                  {g.year ? g.year.name : "Not in an academic year"}
                  {g.year ? <span className="ml-2 font-normal text-muted-foreground">{formatDateRange(g.year.start_date, g.year.end_date)}</span> : null}
                </h2>
                {g.year ? (
                  <Button variant="ghost" size="icon-xs" aria-label={`Delete ${g.year.name}`} onClick={() => setYearToDelete(g.year)}>
                    <Trash2 />
                  </Button>
                ) : null}
              </div>
              {g.semesters.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-4 py-5 text-[13px] text-subtle-foreground">No semesters in this year yet.</p>
              ) : (
                <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                  {g.semesters.map((s) => (
                    <SemesterRow key={s.id} semester={s} />
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
      <AcademicYearDialog open={yearDialog} onOpenChange={setYearDialog} />
      <ConfirmDialog
        open={Boolean(yearToDelete)}
        onOpenChange={(o) => !o && setYearToDelete(null)}
        destructive
        title={`Delete ${yearToDelete?.name ?? ""}?`}
        description="Its semesters and courses are kept and simply no longer grouped under this year."
        confirmLabel="Delete academic year"
        onConfirm={async () => {
          if (yearToDelete) await removeYear.mutateAsync(yearToDelete.id);
        }}
      />
    </>
  );
}

export function SemesterRow({ semester }: { semester: Semester }) {
  const ws = useWorkspace();
  const updatePrefs = useUpdatePreferences();
  const [editing, setEditing] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const p = semesterProgress(semester, ws.clock.date);
  const courses = ws.courses.filter((c) => c.semester_id === semester.id);
  const summary = creditSummary(courses);
  const isCurrent = ws.currentSemester?.id === semester.id;

  const archive = useRepoMutation((repo, archived: boolean) => repo.updateSemester(semester.id, { is_archived: archived }), {
    invalidate: [qk.semesters],
    success: (s) => (s.is_archived ? `${s.name} archived` : `${s.name} restored`),
  });
  const remove = useRepoMutation((repo) => repo.deleteSemester(semester.id), {
    invalidate: [qk.semesters, qk.courses, qk.schedules, qk.instructors, qk.preferences, ["entity"]],
    success: "Semester deleted",
  });

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-4 py-3.5">
      <div className="grid min-w-0 gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-[14px] font-medium">{semester.name}</p>
          {isCurrent ? <Badge variant="primary">Current</Badge> : null}
          {semester.is_archived ? <Badge variant="neutral">Archived</Badge> : <Badge variant={p.status === "active" ? "success" : "outline"}>{p.status === "active" ? `Week ${p.week} of ${p.totalWeeks}` : p.status === "upcoming" ? "Upcoming" : "Ended"}</Badge>}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-muted-foreground">
          <span>{formatDateRange(semester.start_date, semester.end_date)}</span>
          <span>
            {summary.courseCount} course{summary.courseCount === 1 ? "" : "s"}
          </span>
          {summary.ects ? <span className="font-mono tabular">{summary.ects} ECTS</span> : null}
        </div>
        {p.status === "active" ? <Progress value={p.percent} className="max-w-xs" aria-label={`${semester.name} progress`} /> : null}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${semester.name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {!semester.is_archived && !isCurrent ? (
            <DropdownMenuItem onSelect={() => updatePrefs.mutate({ current_semester_id: semester.id })}>
              <Check /> Make current
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil /> Edit
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => archive.mutate(!semester.is_archived)}>
            {semester.is_archived ? <ArchiveRestore /> : <Archive />} {semester.is_archived ? "Restore" : "Archive"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => setConfirm(true)}>
            <Trash2 /> Delete…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SemesterDialog open={editing} onOpenChange={setEditing} semester={semester} />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        destructive
        title={`Delete ${semester.name}?`}
        description={
          courses.length
            ? `This permanently deletes the semester and its ${courses.length} course${courses.length === 1 ? "" : "s"}, including timetables and instructors. Archive it instead to keep your history.`
            : "This permanently deletes the semester."
        }
        confirmLabel="Delete semester"
        onConfirm={() => remove.mutateAsync(undefined)}
      />
    </li>
  );
}

function AcademicYearDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const y = new Date().getFullYear();
  const defaults: AcademicYearInput = { name: `${y}/${String((y + 1) % 100).padStart(2, "0")}`, start_date: `${y}-09-01`, end_date: `${y + 1}-08-31` };
  const form = useForm<AcademicYearInput, unknown, AcademicYearValues>({ resolver: zodResolver(academicYearInputSchema), defaultValues: defaults });
  const save = useRepoMutation((repo, v: AcademicYearValues) => repo.createAcademicYear(v), { invalidate: [qk.academicYears], success: "Academic year created" });
  const errors = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>New academic year</DialogTitle>
          <DialogDescription>Group semesters by academic year to compare progress over time.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={form.handleSubmit(async (v) => {
            await save.mutateAsync(v);
            form.reset(defaults);
            onOpenChange(false);
          })}
        >
          <Field id="year-name" label="Name" error={errors.name?.message}>
            <Input autoFocus {...form.register("name")} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field id="year-start" label="Starts" error={errors.start_date?.message}>
              <Input type="date" {...form.register("start_date")} />
            </Field>
            <Field id="year-end" label="Ends" error={errors.end_date?.message}>
              <Input type="date" {...form.register("end_date")} />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
