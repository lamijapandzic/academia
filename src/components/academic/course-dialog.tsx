"use client";

import * as React from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { courseInputSchema, type CourseInput, type CourseValues } from "@/lib/domain/schemas";
import { COURSE_COLORS, type Course } from "@/lib/domain/types";
import { qk, useRepoMutation, useSemesters } from "@/lib/data/hooks";
import { CourseColorPicker } from "./color-picker";

const numberOrNull = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));

export function CourseDialog({
  open,
  onOpenChange,
  course,
  semesterId,
  onSaved,
  existingCount = 0,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  course?: Course | null;
  semesterId?: string | null;
  onSaved?: (c: Course) => void;
  existingCount?: number;
}) {
  const semesters = useSemesters();
  const isEdit = Boolean(course);
  const activeSemesters = (semesters.data ?? []).filter((s) => !s.is_archived || s.id === course?.semester_id);

  const defaults = React.useMemo<CourseInput>(
    () =>
      course
        ? {
            semester_id: course.semester_id,
            name: course.name,
            code: course.code ?? "",
            description: course.description ?? "",
            credits: course.credits,
            credit_unit: course.credit_unit,
            color: course.color,
            category: course.category ?? "",
            tags: course.tags,
            room: course.room ?? "",
            learning_objectives: course.learning_objectives,
            prerequisites: course.prerequisites,
            textbooks: course.textbooks,
            target_grade: course.target_grade,
          }
        : {
            semester_id: semesterId ?? "",
            name: "",
            code: "",
            description: "",
            credits: null,
            credit_unit: "ECTS",
            color: COURSE_COLORS[existingCount % COURSE_COLORS.length],
            category: "",
            room: "",
            target_grade: null,
          },
    [course, semesterId, existingCount],
  );

  const form = useForm<CourseInput, unknown, CourseValues>({ resolver: zodResolver(courseInputSchema), defaultValues: defaults });
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);

  const save = useRepoMutation(
    (repo, values: CourseValues) => (course ? repo.updateCourse(course.id, values) : repo.createCourse(values)),
    { invalidate: [qk.courses], success: (c) => (isEdit ? "Course updated" : `${c.name} added`) },
  );

  const onSubmit = form.handleSubmit(async (values) => {
    const saved = await save.mutateAsync(values);
    onSaved?.(saved);
    onOpenChange(false);
  });

  const errors = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit course" : "New course"}</DialogTitle>
          <DialogDescription>Only the name is required. You can add instructors and the timetable afterwards.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <Field id="course-name" label="Course name" error={errors.name?.message}>
              <Input autoFocus placeholder="Classical Mechanics" {...form.register("name")} />
            </Field>
            <Field id="course-code" label="Code" optional error={errors.code?.message}>
              <Input placeholder="PHY 201" {...form.register("code")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_100px_120px]">
            <Field id="course-semester" label="Semester" error={errors.semester_id?.message}>
              <Controller
                control={form.control}
                name="semester_id"
                render={({ field }) => (
                  <Select value={field.value || undefined} onValueChange={field.onChange}>
                    <SelectTrigger aria-invalid={errors.semester_id ? true : undefined}>
                      <SelectValue placeholder="Choose a semester" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeSemesters.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field id="course-credits" label="Credits" optional error={errors.credits?.message}>
              <Input type="number" inputMode="decimal" min={0} max={60} step={0.5} placeholder="6" className="tabular" {...form.register("credits", { setValueAs: numberOrNull })} />
            </Field>
            <Field id="course-unit" label="Unit">
              <Controller
                control={form.control}
                name="credit_unit"
                render={({ field }) => (
                  <Select value={field.value ?? "ECTS"} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ECTS">ECTS</SelectItem>
                      <SelectItem value="credits">Credits</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <Field id="course-color" label="Colour">
            <Controller control={form.control} name="color" render={({ field }) => <CourseColorPicker value={field.value ?? "sage"} onChange={field.onChange} />} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="course-room" label="Usual room" optional error={errors.room?.message}>
              <Input placeholder="Physics Building, Hall 2" {...form.register("room")} />
            </Field>
            <Field id="course-category" label="Category" optional error={errors.category?.message}>
              <Input placeholder="Core, Elective…" {...form.register("category")} />
            </Field>
          </div>
          <Field id="course-description" label="Description" optional error={errors.description?.message}>
            <Textarea rows={3} {...form.register("description")} />
          </Field>
          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending || activeSemesters.length === 0}>
              {isEdit ? "Save changes" : "Add course"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
