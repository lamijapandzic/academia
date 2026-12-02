"use client";

import * as React from "react";
import { AlertTriangle, Check, ExternalLink, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { planImport, STATUS_LABEL, type CatalogCourse, type CatalogSyllabus, type SyllabusComponent } from "@/lib/universities/catalog";
import { useImportCourse } from "@/lib/universities/use-catalog";
import { conceptsFromTopics, defaultSectionChoice, describeSection, planCourseSetup, sectionKinds, type SectionChoice } from "@/lib/universities/course-setup";
import { formulasForCourse, packsForCourse } from "@/lib/universities/formula-packs";
import type { UniversityRules } from "@/lib/universities/types";
import { COURSE_COLORS, type Course, type Semester } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/use-i18n";

export function statusVariant(status: CatalogSyllabus["status"]) {
  return status === "current" || status === "imported" ? "success" : status === "historical" ? "warning" : status === "incomplete" ? "danger" : "outline";
}

/**
 * Review screen shown before anything is imported. Every field from the
 * syllabus can be edited; historical or incomplete syllabi need explicit
 * confirmation; the original source is always linked.
 */
export function ImportReview({
  course,
  rules,
  semesters,
  defaultSemesterId,
  existing,
  onClose,
  onImported,
}: {
  course: CatalogCourse | null;
  rules: UniversityRules;
  semesters: Semester[];
  defaultSemesterId: string | null;
  existing: Course[];
  onClose: () => void;
  onImported?: (c: Course) => void;
}) {
  return (
    <Sheet open={Boolean(course)} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-[min(560px,100vw)] overflow-y-auto scrollbar-thin">
        {course ? (
          <ReviewBody key={course.code} course={course} rules={rules} semesters={semesters} defaultSemesterId={defaultSemesterId} existing={existing} onClose={onClose} onImported={onImported} />
        ) : (
          <SheetTitle className="sr-only">Course</SheetTitle>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ReviewBody({
  course,
  rules,
  semesters,
  defaultSemesterId,
  existing,
  onClose,
  onImported,
}: {
  course: CatalogCourse;
  rules: UniversityRules;
  semesters: Semester[];
  defaultSemesterId: string | null;
  existing: Course[];
  onClose: () => void;
  onImported?: (c: Course) => void;
}) {
  const importer = useImportCourse();
  const t = useT();
  const usable = semesters.filter((s) => !s.is_archived);
  const [syllabusSlug, setSyllabusSlug] = React.useState(course.syllabi[0]?.slug ?? "");
  const syllabus = course.syllabi.find((s) => s.slug === syllabusSlug) ?? course.syllabi[0];
  const [components, setComponents] = React.useState<SyllabusComponent[]>(syllabus?.components ?? []);
  const [ects, setEcts] = React.useState(course.ects?.toString() ?? "");
  const [choice, setChoice] = React.useState<SectionChoice>(() => defaultSectionChoice(syllabus?.sections));
  const [include, setInclude] = React.useState({ schedule: true, staff: true, concepts: true, formulas: true });
  const [semesterId, setSemesterId] = React.useState(defaultSemesterId ?? usable[0]?.id ?? "");
  const [confirmed, setConfirmed] = React.useState(false);
  const [editPlan, setEditPlan] = React.useState(false);

  const pickSyllabus = (slug: string) => {
    const next = course.syllabi.find((s) => s.slug === slug);
    setSyllabusSlug(slug);
    setComponents(next?.components ?? []);
    setChoice(defaultSectionChoice(next?.sections));
    setConfirmed(false);
  };

  if (!syllabus) return null;
  const edited = JSON.stringify(components) !== JSON.stringify(syllabus.components);
  const setup = planCourseSetup(course.title, syllabus, choice, include);
  const plan = planImport(
    { code: course.code, title: course.title, ects: ects === "" ? null : Number(ects) },
    { ...syllabus, components, status: edited && syllabus.status === "incomplete" ? "incomplete" : syllabus.status },
    { semester_id: semesterId, color: COURSE_COLORS[existing.filter((c) => c.semester_id === semesterId).length % COURSE_COLORS.length], section: setup.section, rules },
  );
  const duplicate = existing.find((c) => c.semester_id === semesterId && c.catalog_code === course.code && !c.is_archived);
  const blocked = !semesterId || !plan.check.ok || (plan.needsConfirmation && !confirmed);
  const setComp = (i: number, patch: Partial<SyllabusComponent>) => setComponents((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const kinds = sectionKinds(syllabus.sections);
  const lecturer = (syllabus.staff ?? []).find((p) => p.role === "lecturer");
  const warnings = [...setup.warnings, ...plan.warnings];

  return (
    <div className="grid gap-6 p-5 pt-12">
      <div className="grid gap-1.5">
        <p className="font-mono text-[12px] text-muted-foreground">
          {course.code}
          {course.ects != null ? ` · ${course.ects} ECTS` : ""}
        </p>
        <SheetTitle className="text-[19px] leading-tight font-semibold tracking-[-0.015em]">{course.title}</SheetTitle>
        <SheetDescription className="text-[12.5px] text-muted-foreground">
          {lecturer ? `${lecturer.title ? `${lecturer.title} ` : ""}${lecturer.name} · ` : ""}
          {course.unit ?? "IUS"}
        </SheetDescription>
      </div>

      {kinds.length ? (
        <section className="grid gap-3" aria-labelledby="sec-h">
          <h3 id="sec-h" className="text-[13px] font-medium">
            {t("import.sections")}
          </h3>
          {kinds.map((k) => {
            const options = (syllabus.sections ?? []).filter((s) => s.kind === k);
            return (
              <Field key={k} id={`sec-${k}`} label={t(`import.${k}`)}>
                <Select value={choice[k] ?? "none"} onValueChange={(v) => setChoice((c) => ({ ...c, [k]: v === "none" ? null : v }))}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {options.map((o) => (
                      <SelectItem key={o.section} value={o.section}>
                        {`${t("import.section", { n: o.section })} — ${describeSection(o)}`}
                      </SelectItem>
                    ))}
                    <SelectItem value="none">{t("import.none")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            );
          })}
        </section>
      ) : (
        <p className="rounded-md border border-border bg-surface-2 px-3 py-2 text-[12.5px] text-muted-foreground">This syllabus doesn&apos;t publish section times, so the timetable isn&apos;t added. Everything else below is.</p>
      )}

      <section className="grid gap-2 rounded-lg border border-border p-3" aria-labelledby="auto-h">
        <h3 id="auto-h" className="text-[13px] font-medium">
          {t("import.auto")}
        </h3>
        <ul className="grid gap-2 text-[12.5px]">
          <li className="flex items-start gap-2.5">
            <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
            <span>
              Grading plan — {components.length} component{components.length === 1 ? "" : "s"} ({components.map((c) => `${c.name} ${c.weight}%`).join(", ") || "none published"}){" "}
              <button type="button" className="text-foreground underline underline-offset-2" onClick={() => setEditPlan((e) => !e)}>
                {editPlan ? "Hide" : "Edit"}
              </button>
            </span>
          </li>
          <AutoItem id="inc-schedule" checked={include.schedule} onChange={(x) => setInclude((i) => ({ ...i, schedule: x }))} disabled={!kinds.length}>
            Timetable — {setup.schedules.length ? setup.schedules.map((x) => `${["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][x.weekday]} ${x.start_time}`).join(", ") : "no sessions chosen"}
          </AutoItem>
          <AutoItem id="inc-staff" checked={include.staff} onChange={(x) => setInclude((i) => ({ ...i, staff: x }))} disabled={!(syllabus.staff ?? []).length}>
            Teaching staff — {(syllabus.staff ?? []).map((p) => p.name).join(", ") || "not published"}
            {(syllabus.office_hours ?? []).length ? " · office hours" : ""}
          </AutoItem>
          <AutoItem id="inc-concepts" checked={include.concepts} onChange={(x) => setInclude((i) => ({ ...i, concepts: x }))} disabled={!conceptsFromTopics(syllabus.weekly_topics).length}>
            Weekly topics on the Knowledge Map — {conceptsFromTopics(syllabus.weekly_topics).length} topics
          </AutoItem>
          <AutoItem id="inc-formulas" checked={include.formulas} onChange={(x) => setInclude((i) => ({ ...i, formulas: x }))} disabled={!formulasForCourse(course.title).length}>
            Formula sheet — {formulasForCourse(course.title).length ? `${formulasForCourse(course.title).length} standard formulas (${packsForCourse(course.title).map((p) => p.label).join(", ")})` : "none for this subject"}
          </AutoItem>
          {setup.textbooks.length ? (
            <li className="flex items-start gap-2.5">
              <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
              <span className="line-clamp-2">Textbook — {setup.textbooks[0]}</span>
            </li>
          ) : null}
        </ul>
      </section>

      {editPlan ? (
        <section className="grid gap-2" aria-labelledby="comp-h">
          <div className="flex items-center justify-between">
            <h3 id="comp-h" className="text-[13px] font-medium">
              Grading plan
            </h3>
            <span className={cn("font-mono text-[12px] tabular", plan.check.ok ? "text-success" : "text-danger")}>Total {plan.check.total}%</span>
          </div>
          {components.map((c, i) => (
            <div key={i} className="grid grid-cols-[1fr_80px_64px_28px] items-center gap-2">
              <Input aria-label={`Component ${i + 1} name`} value={c.name} onChange={(e) => setComp(i, { name: e.target.value })} className="h-8" />
              <Input aria-label={`Component ${i + 1} weight`} type="number" min={0} max={100} step={0.5} value={c.weight} onChange={(e) => setComp(i, { weight: Number(e.target.value) })} className="h-8 tabular" />
              <Input aria-label={`Component ${i + 1} number of items`} type="number" min={1} max={30} value={c.quantity} onChange={(e) => setComp(i, { quantity: Math.max(1, Math.round(Number(e.target.value) || 1)) })} className="h-8 tabular" />
              <Button variant="ghost" size="icon-xs" aria-label={`Remove ${c.name || `component ${i + 1}`}`} onClick={() => setComponents((cs) => cs.filter((_, j) => j !== i))}>
                <Trash2 />
              </Button>
            </div>
          ))}
          <Button variant="ghost" size="sm" className="w-fit" onClick={() => setComponents((cs) => [...cs, { name: "", weight: 0, quantity: 1 }])}>
            <Plus /> Add component
          </Button>
          {edited ? <p className="text-[11.5px] text-warning">Edited from the official syllabus.</p> : null}
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-4">
        <Field id="imp-sem" label={t("import.semester")}>
          <Select value={semesterId || undefined} onValueChange={setSemesterId}>
            <SelectTrigger>
              <SelectValue placeholder="Choose…" />
            </SelectTrigger>
            <SelectContent>
              {usable.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="imp-ects" label="ECTS">
          <Input type="number" min={0} max={60} value={ects} onChange={(e) => setEcts(e.target.value)} className="tabular" />
        </Field>
      </div>

      {warnings.length || duplicate ? (
        <ul className="grid gap-1.5 rounded-md border border-warning/30 bg-warning/8 px-3 py-2 text-[12.5px]" role="status">
          {duplicate ? (
            <li className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" /> {course.code} is already in this semester. Adding it again creates a second record (for example, a repeated attempt).
            </li>
          ) : null}
          {warnings.map((w) => (
            <li key={w} className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" /> {w}
            </li>
          ))}
        </ul>
      ) : null}

      {plan.needsConfirmation ? (
        <div className="flex items-start gap-2.5">
          <Checkbox id="imp-confirm" checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} className="mt-0.5" />
          <Label htmlFor="imp-confirm" className="leading-snug font-normal">
            I&apos;ve checked the grading plan against my current syllabus or my instructor&apos;s announcement.
          </Label>
        </div>
      ) : null}

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button
          disabled={blocked || importer.pending}
          onClick={async () => {
            const created = await importer.run(plan, setup);
            if (created) {
              onImported?.(created);
              onClose();
            }
          }}
        >
          {importer.pending ? t("import.adding") : t("import.add", { code: course.code })}
        </Button>
      </div>

      <section className="grid gap-1.5 border-t border-border pt-4 text-[12px] text-muted-foreground" aria-label="Source">
        {course.syllabi.length > 1 ? (
          <Field id="syl-version" label="Syllabus version">
            <Select value={syllabus.slug} onValueChange={pickSyllabus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {course.syllabi.map((s) => (
                  <SelectItem key={s.slug} value={s.slug}>
                    {s.academic_year ?? "Year not stated"} {s.semester ?? ""} · {STATUS_LABEL[s.status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
        <p className="flex flex-wrap items-center gap-2">
          <Badge variant={statusVariant(syllabus.status)}>{STATUS_LABEL[syllabus.status]}</Badge>
          {syllabus.academic_year ? `${syllabus.academic_year}${syllabus.semester ? ` · ${syllabus.semester}` : ""}` : "Academic year not stated"}
          {syllabus.retrieved_at ? ` · retrieved ${formatDate(syllabus.retrieved_at)}` : ""}
        </p>
        <a href={syllabus.url} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1 text-foreground underline-offset-2 hover:underline">
          Official syllabus on E-Campus <ExternalLink className="size-3" />
        </a>
        <p className="text-[11px] text-subtle-foreground">{rules.disclaimer}</p>
      </section>
    </div>
  );
}

function AutoItem({ id, checked, onChange, disabled, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <Checkbox id={id} checked={checked && !disabled} disabled={disabled} onCheckedChange={(v) => onChange(v === true)} className="mt-0.5" />
      <Label htmlFor={id} className={cn("leading-snug font-normal", disabled && "text-muted-foreground")}>
        {children}
      </Label>
    </li>
  );
}
