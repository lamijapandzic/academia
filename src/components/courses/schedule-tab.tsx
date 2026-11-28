"use client";

import * as React from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, Clock, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { qk, useCourses, useRepoMutation, useSchedules } from "@/lib/data/hooks";
import { scheduleInputSchema, type ScheduleInput, type ScheduleValues } from "@/lib/domain/schemas";
import type { Course, CourseSchedule } from "@/lib/domain/types";
import { scheduleConflicts } from "@/lib/domain/academic";
import { WEEKDAYS, weekdayName } from "@/lib/domain/time";
import { SESSION_KIND_LABEL } from "@/lib/format";

export function ScheduleTab({ course }: { course: Course }) {
  const schedules = useSchedules();
  const courses = useCourses();
  const [dialog, setDialog] = React.useState<{ open: boolean; session?: CourseSchedule | null }>({ open: false });
  const [toDelete, setToDelete] = React.useState<CourseSchedule | null>(null);
  const remove = useRepoMutation((repo, id: string) => repo.deleteSchedule(id), { invalidate: [qk.schedules, ["entity"]], success: "Session removed" });

  const mine = (schedules.data ?? []).filter((s) => s.course_id === course.id).sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time));

  // Conflicts with any active course in the same semester.
  const semesterCourseIds = new Set((courses.data ?? []).filter((c) => c.semester_id === course.semester_id && !c.is_archived).map((c) => c.id));
  const semesterSessions = (schedules.data ?? []).filter((s) => semesterCourseIds.has(s.course_id));
  const conflicts = scheduleConflicts(semesterSessions).filter((c) => c.a.course_id === course.id || c.b.course_id === course.id);
  const conflictFor = (id: string) =>
    conflicts
      .filter((c) => c.a.id === id || c.b.id === id)
      .map((c) => (c.a.id === id ? c.b : c.a))
      .map((other) => courses.data?.find((x) => x.id === other.course_id)?.name ?? "another session");

  return (
    <div className="grid max-w-3xl gap-4">
      <div className="flex items-center justify-between">
        <p className="text-[13px] text-muted-foreground">Weekly recurring sessions during the semester.</p>
        <Button size="sm" variant="secondary" onClick={() => setDialog({ open: true })}>
          <Plus /> Add session
        </Button>
      </div>
      {mine.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No sessions yet"
          description="Add lectures, tutorials and labs so they appear on your dashboard and timetable."
          action={<Button onClick={() => setDialog({ open: true })}>Add the first session</Button>}
        />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {mine.map((s) => {
            const clashes = conflictFor(s.id);
            return (
              <li key={s.id} className="flex items-center gap-4 px-4 py-3">
                <div className="w-24 shrink-0">
                  <p className="text-[13px] font-medium">{weekdayName(s.weekday)}</p>
                  <p className="font-mono text-[12px] text-muted-foreground tabular">
                    {s.start_time}–{s.end_time}
                  </p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px]">{SESSION_KIND_LABEL[s.kind]}</p>
                  {s.location ? (
                    <p className="flex items-center gap-1 truncate text-[12px] text-muted-foreground">
                      <MapPin className="size-3" /> {s.location}
                    </p>
                  ) : null}
                  {clashes.length ? (
                    <p className="mt-1 flex items-center gap-1 text-[12px] text-warning">
                      <AlertTriangle className="size-3" /> Overlaps with {clashes.join(", ")}
                    </p>
                  ) : null}
                </div>
                <div className="flex gap-0.5">
                  <Button variant="ghost" size="icon-sm" aria-label="Edit session" onClick={() => setDialog({ open: true, session: s })}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Delete session" onClick={() => setToDelete(s)}>
                    <Trash2 />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <SessionDialog open={dialog.open} onOpenChange={(open) => setDialog((d) => ({ ...d, open }))} course={course} session={dialog.session} />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        destructive
        title="Remove this session?"
        description={toDelete ? `${SESSION_KIND_LABEL[toDelete.kind]} on ${weekdayName(toDelete.weekday)} at ${toDelete.start_time} will be removed from your timetable.` : ""}
        confirmLabel="Remove"
        onConfirm={async () => {
          if (toDelete) await remove.mutateAsync(toDelete.id);
        }}
      />
    </div>
  );
}

function SessionDialog({ open, onOpenChange, course, session }: { open: boolean; onOpenChange: (o: boolean) => void; course: Course; session?: CourseSchedule | null }) {
  const defaults = React.useMemo<ScheduleInput>(
    () =>
      session
        ? { course_id: course.id, kind: session.kind, weekday: session.weekday, start_time: session.start_time, end_time: session.end_time, location: session.location ?? "" }
        : { course_id: course.id, kind: "lecture", weekday: 1, start_time: "09:00", end_time: "10:30", location: course.room ?? "" },
    [course, session],
  );
  const form = useForm<ScheduleInput, unknown, ScheduleValues>({ resolver: zodResolver(scheduleInputSchema), defaultValues: defaults });
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);
  const save = useRepoMutation((repo, v: ScheduleValues) => (session ? repo.updateSchedule(session.id, v) : repo.createSchedule(v)), {
    invalidate: [qk.schedules],
    success: session ? "Session updated" : "Session added",
  });
  const errors = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{session ? "Edit session" : "Add session"}</DialogTitle>
          <DialogDescription>Repeats every week between the semester&apos;s start and end dates.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={form.handleSubmit(async (v) => {
            await save.mutateAsync(v);
            onOpenChange(false);
          })}
        >
          <div className="grid grid-cols-2 gap-4">
            <Field id="session-kind" label="Type">
              <Controller
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(SESSION_KIND_LABEL).map(([v, l]) => (
                        <SelectItem key={v} value={v}>
                          {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field id="session-day" label="Day">
              <Controller
                control={form.control}
                name="weekday"
                render={({ field }) => (
                  <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {WEEKDAYS.map((d) => (
                        <SelectItem key={d.value} value={String(d.value)}>
                          {d.long}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field id="session-start" label="Starts" error={errors.start_time?.message}>
              <Input type="time" step={300} className="tabular" {...form.register("start_time")} />
            </Field>
            <Field id="session-end" label="Ends" error={errors.end_time?.message}>
              <Input type="time" step={300} className="tabular" {...form.register("end_time")} />
            </Field>
          </div>
          <Field id="session-location" label="Location" optional error={errors.location?.message}>
            <Input placeholder="Building, room" {...form.register("location")} />
          </Field>
          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {session ? "Save" : "Add session"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
