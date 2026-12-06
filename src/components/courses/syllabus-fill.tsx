"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { errorMessage, qk, useEntities, useInstructors, useProfile, useSchedules } from "@/lib/data/hooks";
import { useRepository } from "@/lib/data/provider";
import type { Course } from "@/lib/domain/types";
import type { CatalogCourse, CatalogSyllabus } from "@/lib/universities/catalog";
import { defaultSectionChoice, describeSection, planCourseSetup, sectionKinds, type SectionChoice } from "@/lib/universities/course-setup";
import { useCatalog } from "@/lib/universities/use-catalog";
import { useT } from "@/lib/i18n/use-i18n";

/** The catalog entry and syllabus a course was created from (or matches by code). */
export function useCatalogMatch(course: Course): { entry: CatalogCourse; syllabus: CatalogSyllabus } | null {
  const profile = useProfile();
  const uni = course.catalog_university ?? profile.data?.university_id ?? null;
  const catalog = useCatalog(uni);
  const code = (course.catalog_code ?? course.code ?? "").replace(/\s/g, "").toUpperCase();
  const entry = code ? catalog.data?.courses.find((c) => c.code === code) : undefined;
  if (!entry?.syllabi.length) return null;
  const syllabus = entry.syllabi.find((s) => s.url === course.catalog_source_url) ?? entry.syllabi[0]!;
  return { entry, syllabus };
}

/**
 * Banner on a course created before one-click setup existed (or set up by
 * hand): offers to fill in sections, staff, topics and formulas from the
 * syllabus. Only adds what is missing — nothing is overwritten or duplicated.
 */
export function SyllabusFillBanner({ course }: { course: Course }) {
  const match = useCatalogMatch(course);
  const schedules = useSchedules();
  const instructors = useInstructors();
  const formulas = useEntities("formulas");
  const [open, setOpen] = React.useState(false);
  if (!match || schedules.isPending || instructors.isPending || formulas.isPending) return null;
  const missing = [
    !(schedules.data ?? []).some((s) => s.course_id === course.id) && (match.syllabus.sections ?? []).length ? "timetable" : null,
    !(instructors.data ?? []).some((i) => i.course_id === course.id) && (match.syllabus.staff ?? []).length ? "teaching staff" : null,
    !(formulas.data ?? []).some((f) => f.course_id === course.id) && planCourseSetup(course.name, match.syllabus, {}, { schedule: false, staff: false, concepts: false, formulas: true }).formulas.length ? "formulas" : null,
  ].filter(Boolean);
  if (!missing.length) return null;
  return (
    <>
      <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-primary/25 bg-primary/5 px-4 py-3 text-[13px]">
        <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 flex-1">
          The {match.entry.code} syllabus has your course&apos;s {missing.join(", ")}. Add them in one step?
        </span>
        <Button size="sm" onClick={() => setOpen(true)}>
          Fill in from syllabus
        </Button>
      </div>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-[min(520px,100vw)] overflow-y-auto">
          {open ? <FillForm course={course} syllabus={match.syllabus} onDone={() => setOpen(false)} /> : <SheetTitle className="sr-only">Fill in</SheetTitle>}
        </SheetContent>
      </Sheet>
    </>
  );
}

function FillForm({ course, syllabus, onDone }: { course: Course; syllabus: CatalogSyllabus; onDone: () => void }) {
  const t = useT();
  const repo = useRepository();
  const qc = useQueryClient();
  const schedules = useSchedules();
  const instructors = useInstructors();
  const formulas = useEntities("formulas");
  const nodes = useEntities("knowledge_nodes");
  const [choice, setChoice] = React.useState<SectionChoice>(() => defaultSectionChoice(syllabus.sections));
  const [include, setInclude] = React.useState({ schedule: true, staff: true, concepts: true, formulas: true });
  const [busy, setBusy] = React.useState(false);
  const kinds = sectionKinds(syllabus.sections);
  const plan = planCourseSetup(course.name, syllabus, choice, include);

  const mine = <T extends { course_id: string | null }>(rows: T[] | undefined) => (rows ?? []).filter((r) => r.course_id === course.id);
  const hasSchedule = mine(schedules.data).length > 0;
  const staffNames = new Set(mine(instructors.data).map((i) => i.name.toLowerCase()));
  const formulaNames = new Set(mine(formulas.data).map((f) => f.name.toLowerCase()));
  const nodeNames = new Set(mine(nodes.data).map((n) => n.name.toLowerCase()));
  const newSchedules = hasSchedule ? [] : plan.schedules;
  const newStaff = plan.instructors.filter((i) => !staffNames.has(i.name.toLowerCase()));
  const newFormulas = plan.formulas.filter((f) => !formulaNames.has(f.name.toLowerCase()));
  const newConcepts = plan.concepts.filter((c) => !nodeNames.has(c.toLowerCase()));

  const apply = async () => {
    setBusy(true);
    try {
      for (const sc of newSchedules) await repo.createSchedule({ course_id: course.id, ...sc });
      for (const ins of newStaff) await repo.createInstructor({ course_id: course.id, ...ins });
      const startPos = mine(nodes.data).length;
      if (newConcepts.length) await repo.createMany("knowledge_nodes", newConcepts.map((name, i) => ({ course_id: course.id, name, position: startPos + i })));
      if (newFormulas.length)
        await repo.createMany(
          "formulas",
          newFormulas.map((f, i) => ({ course_id: course.id, name: f.name, latex: f.latex, description: f.description ?? null, variables: f.variables ?? [], tags: [f.pack.toLowerCase()], position: i })),
        );
      const patch: { section?: string | null; room?: string | null; textbooks?: string[] } = {};
      if (!course.section && plan.section) patch.section = plan.section;
      if (!course.room && plan.room && newSchedules.length) patch.room = plan.room;
      if (!course.textbooks.length && plan.textbooks.length) patch.textbooks = plan.textbooks;
      if (Object.keys(patch).length) await repo.updateCourse(course.id, patch);
      await Promise.all([qc.invalidateQueries({ queryKey: qk.courses }), qc.invalidateQueries({ queryKey: qk.schedules }), qc.invalidateQueries({ queryKey: qk.instructors }), qc.invalidateQueries({ queryKey: ["entity"] })]);
      toast.success(`${course.code ?? course.name} filled in from the syllabus`);
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const nothing = !newSchedules.length && !newStaff.length && !newFormulas.length && !newConcepts.length;
  return (
    <div className="grid gap-5 p-5 pt-12">
      <div className="grid gap-1">
        <SheetTitle className="text-[18px] font-semibold">Fill in {course.code ?? course.name}</SheetTitle>
        <SheetDescription className="text-[12.5px] text-muted-foreground">Only missing items are added. Your grades, notes and anything you entered stay as they are.</SheetDescription>
      </div>
      {kinds.length && !hasSchedule ? (
        <section className="grid gap-3" aria-label={t("import.sections")}>
          <h3 className="text-[13px] font-medium">{t("import.sections")}</h3>
          {kinds.map((k) => (
            <Field key={k} id={`fill-${k}`} label={t(`import.${k}`)}>
              <Select value={choice[k] ?? "none"} onValueChange={(v) => setChoice((c) => ({ ...c, [k]: v === "none" ? null : v }))}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(syllabus.sections ?? [])
                    .filter((s) => s.kind === k)
                    .map((o) => (
                      <SelectItem key={o.section} value={o.section}>
                        {`${t("import.section", { n: o.section })} — ${describeSection(o)}`}
                      </SelectItem>
                    ))}
                  <SelectItem value="none">{t("import.none")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          ))}
        </section>
      ) : null}
      <ul className="grid gap-2 text-[12.5px]" aria-label="Will be added">
        <Item id="fill-schedule" checked={include.schedule} disabled={!newSchedules.length && include.schedule} onChange={(v) => setInclude((i) => ({ ...i, schedule: v }))}>
          {hasSchedule ? "Timetable — already set up" : `Timetable — ${newSchedules.length} session${newSchedules.length === 1 ? "" : "s"}`}
        </Item>
        <Item id="fill-staff" checked={include.staff} disabled={!plan.instructors.length} onChange={(v) => setInclude((i) => ({ ...i, staff: v }))}>
          Teaching staff — {newStaff.length ? newStaff.map((s) => s.name).join(", ") : "nothing new"}
        </Item>
        <Item id="fill-concepts" checked={include.concepts} disabled={!plan.concepts.length && include.concepts} onChange={(v) => setInclude((i) => ({ ...i, concepts: v }))}>
          Knowledge Map topics — {newConcepts.length} new
        </Item>
        <Item id="fill-formulas" checked={include.formulas} disabled={!plan.formulas.length && include.formulas} onChange={(v) => setInclude((i) => ({ ...i, formulas: v }))}>
          Formulas — {newFormulas.length} new
        </Item>
      </ul>
      {plan.warnings.length ? (
        <ul className="grid gap-1 text-[12px] text-warning" role="status">
          {plan.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button onClick={() => void apply()} disabled={busy || nothing}>
          {busy ? t("import.adding") : "Fill in"}
        </Button>
      </div>
    </div>
  );
}

function Item({ id, checked, disabled, onChange, children }: { id: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <Checkbox id={id} checked={checked && !disabled} disabled={disabled} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5" />
      <Label htmlFor={id} className="leading-snug font-normal">
        {children}
      </Label>
    </li>
  );
}
