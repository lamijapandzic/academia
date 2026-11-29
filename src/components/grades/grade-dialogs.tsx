"use client";

import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useEntityMutations } from "@/lib/data/hooks";
import {
  assessmentCategoryInputSchema,
  assessmentInputSchema,
  gradingSchemeInputSchema,
  type EntityInput,
  type EntityValues,
} from "@/lib/domain/schemas";
import { SCALE_PRESETS } from "@/lib/domain/grades";
import { ASSESSMENT_KINDS, type Assessment, type AssessmentCategory, type GradingScheme, type ScaleBandRow } from "@/lib/domain/types";
import { ASSESSMENT_KIND_LABEL } from "@/lib/format";

const numberOrNull = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));
const numberOrUndefined = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? undefined : Number(v));

/* ------------------------------------------------------------------ */

export function SchemeDialog({
  open,
  onOpenChange,
  courseId,
  scheme,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  courseId: string;
  scheme: GradingScheme | null;
}) {
  const { create, update } = useEntityMutations("grading_schemes", { updated: "Grading settings saved", created: "Grading set up" });
  const defaults = React.useMemo<EntityInput<"grading_schemes">>(
    () =>
      scheme
        ? { course_id: courseId, mode: scheme.mode, pass_percent: scheme.pass_percent, scale: scheme.scale, pass_fail: scheme.pass_fail, counts_toward_gpa: scheme.counts_toward_gpa, manual_final_percent: scheme.manual_final_percent, university_id: scheme.university_id, rounding: scheme.rounding }
        : { course_id: courseId, mode: "weighted", pass_percent: 50, scale: [], pass_fail: false, counts_toward_gpa: true, manual_final_percent: null, university_id: null, rounding: "none" },
    [scheme, courseId],
  );
  const form = useForm<EntityInput<"grading_schemes">, unknown, EntityValues<"grading_schemes">>({ resolver: zodResolver(gradingSchemeInputSchema), defaultValues: defaults });
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);
  const scale = (useWatch({ control: form.control, name: "scale" }) ?? []) as ScaleBandRow[];
  const mode = useWatch({ control: form.control, name: "mode" });

  const applyPreset = (id: string) => {
    const p = SCALE_PRESETS.find((x) => x.id === id);
    if (!p) return;
    form.setValue("scale", p.scale.map((b) => ({ ...b })), { shouldDirty: true });
    form.setValue("pass_percent", p.pass_percent, { shouldDirty: true });
    form.setValue("university_id", p.id === "ius" ? "ius" : null, { shouldDirty: true });
  };
  const setBand = (i: number, patch: Partial<ScaleBandRow>) =>
    form.setValue("scale", scale.map((b, j) => (j === i ? { ...b, ...patch } : b)), { shouldDirty: true });

  const onSubmit = form.handleSubmit(async (v) => {
    const sorted = { ...v, scale: [...v.scale].sort((a, b) => b.min_percent - a.min_percent) };
    if (scheme) await update.mutateAsync({ id: scheme.id, patch: sorted });
    else await create.mutateAsync(sorted);
    onOpenChange(false);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{scheme ? "Grading settings" : "Set up grading"}</DialogTitle>
          <DialogDescription>Copy these from your syllabus. All calculations are exact and happen on your device.</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={onSubmit} className="grid gap-5">
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-[13px] font-medium">How is the course graded?</legend>
            <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["weighted", "Weighted categories", "e.g. Midterm 35%, Final 40%, Quizzes 10%…"],
                  ["points", "Total points", "Every point counts equally across the course."],
                ] as const
              ).map(([value, title, hint]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={mode === value}
                  onClick={() => form.setValue("mode", value, { shouldDirty: true })}
                  className={`grid gap-0.5 rounded-lg border p-3 text-left transition-colors ${mode === value ? "border-primary/50 ring-2 ring-primary/15" : "border-border hover:border-border-strong"}`}
                >
                  <span className="text-[13px] font-medium">{title}</span>
                  <span className="text-[12px] text-muted-foreground">{hint}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
            <Field id="scheme-preset" label="Grade scale" hint="Start from a preset, then adjust thresholds to your syllabus.">
              <Select onValueChange={applyPreset}>
                <SelectTrigger>
                  <SelectValue placeholder={scale.length ? "Custom (edited below)" : "Choose a preset"} />
                </SelectTrigger>
                <SelectContent>
                  {SCALE_PRESETS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="scheme-pass" label="Pass mark (%)" error={form.formState.errors.pass_percent?.message}>
              <Input type="number" min={0} max={100} step={0.5} className="tabular" {...form.register("pass_percent", { setValueAs: numberOrUndefined })} />
            </Field>
          </div>

          {scale.length ? (
            <div className="grid gap-1.5">
              <div className="grid grid-cols-[1fr_1fr_1fr_32px] gap-2 px-1 text-[11.5px] font-medium text-subtle-foreground">
                <span>Grade</span>
                <span>From (%)</span>
                <span>Grade points</span>
                <span />
              </div>
              <div className="grid max-h-56 gap-1.5 overflow-y-auto pr-1 scrollbar-thin">
                {scale.map((b, i) => (
                  <div key={i} className="grid grid-cols-[1fr_1fr_1fr_32px] items-center gap-2">
                    <Input aria-label={`Grade ${i + 1} label`} value={b.label} onChange={(e) => setBand(i, { label: e.target.value })} className="h-8" />
                    <Input aria-label={`Grade ${i + 1} minimum percent`} type="number" min={0} max={100} value={b.min_percent} onChange={(e) => setBand(i, { min_percent: Number(e.target.value) })} className="h-8 tabular" />
                    <Input aria-label={`Grade ${i + 1} points`} type="number" min={0} step={0.1} value={b.points ?? ""} placeholder="—" onChange={(e) => setBand(i, { points: e.target.value === "" ? null : Number(e.target.value) })} className="h-8 tabular" />
                    <Button variant="ghost" size="icon-xs" aria-label={`Remove grade ${b.label}`} onClick={() => form.setValue("scale", scale.filter((_, j) => j !== i), { shouldDirty: true })}>
                      <Trash2 />
                    </Button>
                  </div>
                ))}
              </div>
              <Button variant="ghost" size="sm" className="w-fit" onClick={() => form.setValue("scale", [...scale, { label: "", min_percent: 0, points: null }], { shouldDirty: true })}>
                <Plus /> Add grade
              </Button>
              <p className="text-[11.5px] text-muted-foreground">Leave grade points empty for grades that don&apos;t count toward your GPA (for example, a failing grade that must be retaken).</p>
            </div>
          ) : null}

          <div className="grid gap-3 rounded-lg border border-border p-3">
            <Controller
              control={form.control}
              name="pass_fail"
              render={({ field }) => (
                <label className="flex items-center justify-between gap-3 text-[13px]">
                  Pass/fail course (excluded from GPA)
                  <Switch checked={field.value ?? false} onCheckedChange={field.onChange} />
                </label>
              )}
            />
            <Controller
              control={form.control}
              name="counts_toward_gpa"
              render={({ field }) => (
                <label className="flex items-center justify-between gap-3 text-[13px]">
                  Counts toward GPA
                  <Switch checked={field.value ?? true} onCheckedChange={field.onChange} />
                </label>
              )}
            />
          </div>

          <Field id="scheme-rounding" label="Rounding before the letter grade" hint="Use exact values unless your instructor or university confirms a rounding rule. IUS's Study Rules don't state one.">
            <Controller
              control={form.control}
              name="rounding"
              render={({ field }) => (
                <Select value={field.value ?? "none"} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Exact (no rounding)</SelectItem>
                    <SelectItem value="half_up_integer">Round half up to a whole point (54.5 → 55)</SelectItem>
                    <SelectItem value="half_up_one_decimal">Round half up to one decimal</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </Field>

          <Field id="scheme-final" label="Final result (%)" optional hint="For finished courses without itemised grades. Overrides the calculated result.">
            <Input type="number" min={0} max={200} step={0.1} className="tabular sm:w-32" {...form.register("manual_final_percent", { setValueAs: numberOrNull })} />
          </Field>

          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || update.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */

export function CategoryDialog({
  open,
  onOpenChange,
  courseId,
  category,
  mode,
  nextPosition,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  courseId: string;
  category: AssessmentCategory | null;
  mode: "weighted" | "points";
  nextPosition: number;
}) {
  const { create, update } = useEntityMutations("assessment_categories");
  const defaults = React.useMemo<EntityInput<"assessment_categories">>(
    () =>
      category
        ? { course_id: courseId, name: category.name, weight: category.weight, drop_lowest: category.drop_lowest, is_bonus: category.is_bonus, position: category.position }
        : { course_id: courseId, name: "", weight: mode === "points" ? 0 : 20, drop_lowest: 0, is_bonus: false, position: nextPosition },
    [category, courseId, mode, nextPosition],
  );
  const form = useForm<EntityInput<"assessment_categories">, unknown, EntityValues<"assessment_categories">>({ resolver: zodResolver(assessmentCategoryInputSchema), defaultValues: defaults });
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);
  const errors = form.formState.errors;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{category ? "Edit category" : "New category"}</DialogTitle>
          <DialogDescription>A group of assessments that share a weight, like &ldquo;Quizzes&rdquo; or &ldquo;Final exam&rdquo;.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={form.handleSubmit(async (v) => {
            if (category) await update.mutateAsync({ id: category.id, patch: v });
            else await create.mutateAsync(v);
            onOpenChange(false);
          })}
        >
          <Field id="cat-name" label="Name" error={errors.name?.message}>
            <Input autoFocus placeholder="Quizzes" {...form.register("name")} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            {mode === "weighted" ? (
              <Field id="cat-weight" label="Weight (%)" error={errors.weight?.message}>
                <Input type="number" min={0} max={100} step={0.5} className="tabular" {...form.register("weight", { setValueAs: numberOrUndefined })} />
              </Field>
            ) : null}
            <Field id="cat-drop" label="Drop lowest" hint="Number of lowest results to ignore." error={errors.drop_lowest?.message}>
              <Input type="number" min={0} max={50} step={1} className="tabular" {...form.register("drop_lowest", { setValueAs: numberOrUndefined })} />
            </Field>
          </div>
          <Controller
            control={form.control}
            name="is_bonus"
            render={({ field }) => (
              <div className="flex items-start gap-2.5">
                <Checkbox id="cat-bonus" checked={field.value ?? false} onCheckedChange={(v) => field.onChange(v === true)} className="mt-0.5" />
                <div className="grid gap-0.5">
                  <Label htmlFor="cat-bonus">Bonus category</Label>
                  <p className="text-[12px] text-muted-foreground">Adds points on top of the course total without counting against you.</p>
                </div>
              </div>
            )}
          />
          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || update.isPending}>
              {category ? "Save" : "Add category"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */

export function AssessmentDialog({
  open,
  onOpenChange,
  courseId,
  categories,
  assessment,
  defaultCategoryId,
  nextPosition,
  assessments = [],
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  courseId: string;
  categories: AssessmentCategory[];
  assessment: Assessment | null;
  defaultCategoryId?: string;
  nextPosition: number;
  /** Other assessments in the course (for linking a makeup exam). */
  assessments?: Assessment[];
}) {
  const { create, update } = useEntityMutations("assessments");
  const defaults = React.useMemo<EntityInput<"assessments">>(
    () =>
      assessment
        ? {
            course_id: courseId,
            category_id: assessment.category_id,
            name: assessment.name,
            kind: assessment.kind,
            max_points: assessment.max_points,
            earned_points: assessment.earned_points,
            status: assessment.status,
            due_date: assessment.due_date,
            due_time: assessment.due_time,
            min_required_percent: assessment.min_required_percent,
            location: assessment.location ?? "",
            notes: assessment.notes ?? "",
            position: assessment.position,
            replaces_assessment_id: assessment.replaces_assessment_id,
          }
        : { course_id: courseId, category_id: defaultCategoryId ?? categories[0]?.id ?? "", name: "", kind: "assignment", max_points: 100, earned_points: null, status: "pending", due_date: null, due_time: null, min_required_percent: null, location: "", notes: "", position: nextPosition },
    [assessment, courseId, defaultCategoryId, categories, nextPosition],
  );
  const form = useForm<EntityInput<"assessments">, unknown, EntityValues<"assessments">>({ resolver: zodResolver(assessmentInputSchema), defaultValues: defaults });
  React.useEffect(() => {
    if (open) form.reset(defaults);
  }, [open, defaults, form]);
  const errors = form.formState.errors;
  const status = useWatch({ control: form.control, name: "status" });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{assessment ? "Edit assessment" : "New assessment"}</DialogTitle>
          <DialogDescription>Exams and deadlines with a date appear on your calendar automatically.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={form.handleSubmit(async (v) => {
            const values = { ...v, earned_points: v.status === "graded" ? v.earned_points : v.status === "excused" ? null : v.earned_points };
            if (values.earned_points != null && values.status === "pending") values.status = "graded";
            if (assessment) await update.mutateAsync({ id: assessment.id, patch: values });
            else await create.mutateAsync(values);
            onOpenChange(false);
          })}
        >
          <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
            <Field id="as-name" label="Name" error={errors.name?.message}>
              <Input autoFocus placeholder="Midterm exam" {...form.register("name")} />
            </Field>
            <Field id="as-kind" label="Type">
              <Controller
                control={form.control}
                name="kind"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ASSESSMENT_KINDS.map((k) => (
                        <SelectItem key={k} value={k}>
                          {ASSESSMENT_KIND_LABEL[k]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="as-category" label="Category" error={errors.category_id?.message} className="sm:col-span-1">
              <Controller
                control={form.control}
                name="category_id"
                render={({ field }) => (
                  <Select value={field.value || undefined} onValueChange={field.onChange}>
                    <SelectTrigger aria-invalid={errors.category_id ? true : undefined}>
                      <SelectValue placeholder="Choose…" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field id="as-max" label="Out of (points)" error={errors.max_points?.message}>
              <Input type="number" min={0} step="any" className="tabular" {...form.register("max_points", { setValueAs: numberOrUndefined })} />
            </Field>
            <Field id="as-status" label="Status">
              <Controller
                control={form.control}
                name="status"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">Not graded yet</SelectItem>
                      <SelectItem value="graded">Graded</SelectItem>
                      <SelectItem value="excused">Excused</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
          </div>
          {status !== "excused" ? (
            <Field id="as-earned" label="Points earned" optional hint="Leave empty until it's graded." error={errors.earned_points?.message || errors.root?.message}>
              <Input type="number" min={0} step="any" className="tabular sm:w-40" {...form.register("earned_points", { setValueAs: numberOrNull })} />
            </Field>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field id="as-date" label="Date" optional>
              <Input type="date" {...form.register("due_date", { setValueAs: (v) => v || null })} />
            </Field>
            <Field id="as-time" label="Time" optional>
              <Input type="time" className="tabular" {...form.register("due_time", { setValueAs: (v) => v || null })} />
            </Field>
            <Field id="as-min" label="Minimum to pass (%)" optional hint="e.g. 40% on the final.">
              <Input type="number" min={0} max={100} className="tabular" {...form.register("min_required_percent", { setValueAs: numberOrNull })} />
            </Field>
          </div>
          <Field id="as-makeup" label="Makeup for" optional hint="A graded makeup replaces the result of the assessment it makes up for and has no weight of its own.">
            <Controller
              control={form.control}
              name="replaces_assessment_id"
              render={({ field }) => (
                <Select value={field.value ?? "none"} onValueChange={(v) => field.onChange(v === "none" ? null : v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Not a makeup</SelectItem>
                    {assessments
                      .filter((a) => a.id !== assessment?.id && !a.replaces_assessment_id)
                      .map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
          <Field id="as-location" label="Location" optional>
            <Input placeholder="Exam hall" {...form.register("location")} />
          </Field>
          <Field id="as-notes" label="Notes" optional>
            <Textarea rows={2} {...form.register("notes")} />
          </Field>
          <DialogFooter>
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={create.isPending || update.isPending}>
              {assessment ? "Save" : "Add assessment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
