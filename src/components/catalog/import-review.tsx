"use client";

import * as React from "react";
import { AlertTriangle, ExternalLink, Plus, Trash2 } from "lucide-react";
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
import type { UniversityRules } from "@/lib/universities/types";
import { COURSE_COLORS, type Course, type Semester } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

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
  const usable = semesters.filter((s) => !s.is_archived);
  const [syllabusSlug, setSyllabusSlug] = React.useState(course.syllabi[0]?.slug ?? "");
  const syllabus = course.syllabi.find((s) => s.slug === syllabusSlug) ?? course.syllabi[0];
  const [components, setComponents] = React.useState<SyllabusComponent[]>(syllabus?.components ?? []);
  const [ects, setEcts] = React.useState(course.ects?.toString() ?? "");
  const [section, setSection] = React.useState("");
  const [semesterId, setSemesterId] = React.useState(defaultSemesterId ?? usable[0]?.id ?? "");
  const [confirmed, setConfirmed] = React.useState(false);

  const pickSyllabus = (slug: string) => {
    setSyllabusSlug(slug);
    setComponents(course.syllabi.find((s) => s.slug === slug)?.components ?? []);
    setConfirmed(false);
  };

  if (!syllabus) return null;
  const edited = JSON.stringify(components) !== JSON.stringify(syllabus.components);
  const plan = planImport(
    { code: course.code, title: course.title, ects: ects === "" ? null : Number(ects) },
    { ...syllabus, components, status: edited && syllabus.status === "incomplete" ? "incomplete" : syllabus.status },
    { semester_id: semesterId, color: COURSE_COLORS[existing.filter((c) => c.semester_id === semesterId).length % COURSE_COLORS.length], section, rules },
  );
  const duplicate = existing.find((c) => c.semester_id === semesterId && c.catalog_code === course.code && !c.is_archived);
  const blocked = !semesterId || !plan.check.ok || (plan.needsConfirmation && !confirmed);
  const setComp = (i: number, patch: Partial<SyllabusComponent>) => setComponents((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  return (
    <div className="grid gap-6 p-5 pt-12">
      <div className="grid gap-1.5">
        <p className="font-mono text-[12px] text-muted-foreground">{course.code}</p>
        <SheetTitle className="text-[19px] leading-tight font-semibold tracking-[-0.015em]">{course.title}</SheetTitle>
        <SheetDescription className="text-[12.5px] text-muted-foreground">
          {course.unit ?? "IUS"} · Review everything below before adding it. Nothing is saved until you press Add.
        </SheetDescription>
      </div>

      <section className="grid gap-2 rounded-lg border border-border p-3" aria-label="Source">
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
        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <Badge variant={statusVariant(syllabus.status)}>{STATUS_LABEL[syllabus.status]}</Badge>
          <span className="text-muted-foreground">
            {syllabus.academic_year ? `${syllabus.academic_year}${syllabus.semester ? ` · ${syllabus.semester}` : ""}` : "Academic year not stated"}
            {syllabus.retrieved_at ? ` · retrieved ${formatDate(syllabus.retrieved_at)}` : ""}
          </span>
        </div>
        <a href={syllabus.url} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1 text-[12.5px] text-foreground underline-offset-2 hover:underline">
          Official syllabus on E-Campus <ExternalLink className="size-3" />
        </a>
      </section>

      {syllabus.status === "not_retrieved" ? (
        <p className="rounded-md border border-border bg-surface-2 px-3 py-2 text-[12.5px] text-muted-foreground">
          The syllabus for this course hasn&apos;t been retrieved into Academia&apos;s catalog yet. Open the official page and enter the assessment plan below, or use “Import from E-Campus link”.
        </p>
      ) : null}

      <section className="grid gap-2" aria-labelledby="comp-h">
        <div className="flex items-center justify-between">
          <h3 id="comp-h" className="text-[13px] font-medium">
            Assessment plan
          </h3>
          <span className={cn("font-mono text-[12px] tabular", plan.check.ok ? "text-success" : "text-danger")}>Total {plan.check.total}%</span>
        </div>
        <div className="grid grid-cols-[1fr_80px_64px_28px] gap-2 px-0.5 text-[11.5px] text-subtle-foreground">
          <span>Component</span>
          <span>Weight %</span>
          <span>Items</span>
          <span />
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
        <p className="text-[11.5px] text-muted-foreground">
          The weight is the component&apos;s total share of the course. Several items (e.g. 3 quizzes) share that weight equally — a 20% quiz component stays 20% in total. Adjust if your instructor announced a different arrangement for your section.
        </p>
        {edited ? <p className="text-[11.5px] text-warning">Edited from the official syllabus.</p> : null}
      </section>

      <div className="grid grid-cols-2 gap-4">
        <Field id="imp-sem" label="Add to semester">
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
        <Field id="imp-section" label="Section" optional className="col-span-2">
          <Input value={section} onChange={(e) => setSection(e.target.value)} placeholder="e.g. Section 2" maxLength={40} />
        </Field>
      </div>

      {plan.warnings.length || duplicate ? (
        <ul className="grid gap-1.5 rounded-md border border-warning/30 bg-warning/8 px-3 py-2 text-[12.5px]" role="status">
          {duplicate ? (
            <li className="flex gap-2">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" /> {course.code} is already in this semester. Adding it again creates a second record (for example, a repeated attempt).
            </li>
          ) : null}
          {plan.warnings.map((w) => (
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
            I&apos;ve checked this assessment plan against my current syllabus or my instructor&apos;s announcement.
          </Label>
        </div>
      ) : null}

      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          disabled={blocked || importer.pending}
          onClick={async () => {
            const created = await importer.run(plan);
            if (created) {
              onImported?.(created);
              onClose();
            }
          }}
        >
          {importer.pending ? "Adding…" : `Add ${course.code}`}
        </Button>
      </div>
      <p className="text-[11px] text-subtle-foreground">{rules.disclaimer}</p>
    </div>
  );
}
