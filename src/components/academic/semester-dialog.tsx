"use client";

import * as React from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { semesterInputSchema, type SemesterInput, type SemesterValues } from "@/lib/domain/schemas";
import type { Semester } from "@/lib/domain/types";
import { qk, useAcademicYears, useRepoMutation, useUpdatePreferences } from "@/lib/data/hooks";
import { addDays, browserTimeZone, wallClock } from "@/lib/domain/time";
import { suggestSemesterName } from "@/lib/domain/academic";

export function SemesterDialog({
  open,
  onOpenChange,
  semester,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  semester?: Semester | null;
  onSaved?: (s: Semester) => void;
}) {
  const years = useAcademicYears();
  const updatePrefs = useUpdatePreferences();
  const isEdit = Boolean(semester);

  const defaults = React.useMemo<SemesterInput>(() => {
    if (semester) {
      return {
        name: semester.name,
        academic_year_id: semester.academic_year_id,
        start_date: semester.start_date,
        end_date: semester.end_date,
        target_gpa: semester.target_gpa,
        notes: semester.notes ?? "",
      };
    }
    const today = wallClock(new Date(), browserTimeZone()).date;
    return { name: suggestSemesterName(today), academic_year_id: null, start_date: today, end_date: addDays(today, 7 * 15 - 1), target_gpa: null, notes: "" };
  }, [semester]);

  const form = useForm<SemesterInput, unknown, SemesterValues>({ resolver: zodResolver(semesterInputSchema), defaultValues: defaults });
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);

  const save = useRepoMutation(
    (repo, values: SemesterValues) => (semester ? repo.updateSemester(semester.id, values) : repo.createSemester(values)),
    { invalidate: [qk.semesters], success: isEdit ? "Semester updated" : "Semester created" },
  );

  const onSubmit = form.handleSubmit(async (values) => {
    const saved = await save.mutateAsync(values);
    if (!isEdit) updatePrefs.mutate({ current_semester_id: saved.id });
    onSaved?.(saved);
    onOpenChange(false);
  });

  const errors = form.formState.errors;
  const yearId = useWatch({ control: form.control, name: "academic_year_id" });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit semester" : "New semester"}</DialogTitle>
          <DialogDescription>Dates are inclusive. Teaching weeks are counted from the start date.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <Field id="semester-name" label="Name" error={errors.name?.message}>
            <Input autoFocus placeholder="Winter 2026/27" {...form.register("name")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="semester-start" label="Starts" error={errors.start_date?.message}>
              <Input type="date" {...form.register("start_date")} />
            </Field>
            <Field id="semester-end" label="Ends" error={errors.end_date?.message}>
              <Input type="date" {...form.register("end_date")} />
            </Field>
          </div>
          {(years.data?.length ?? 0) > 0 ? (
            <Field id="semester-year" label="Academic year" optional>
              <Select value={yearId ?? "none"} onValueChange={(v) => form.setValue("academic_year_id", v === "none" ? null : v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No academic year</SelectItem>
                  {years.data?.map((y) => (
                    <SelectItem key={y.id} value={y.id}>
                      {y.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          <Field id="semester-notes" label="Notes" optional error={errors.notes?.message}>
            <Textarea rows={3} placeholder="Goals, reminders, anything useful for this term" {...form.register("notes")} />
          </Field>
          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {isEdit ? "Save changes" : "Create semester"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
