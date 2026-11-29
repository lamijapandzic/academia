"use client";

import * as React from "react";
import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HonorsLine, SourceBadge } from "@/components/progress/academic-progress";
import { qk, useRepoMutation } from "@/lib/data/hooks";
import type { CourseGradeSummary } from "@/lib/domain/grade-summary";
import type { Course } from "@/lib/domain/types";
import { AssumptionInUse } from "@/components/progress/assumptions";
import { assumptionsInUse, resolveGrade } from "@/lib/universities/academic-record";
import { useAcademicRecord } from "@/lib/universities/use-academic-record";

const STATUS_LABEL: Record<Course["enrollment_status"], string> = {
  in_progress: "In progress",
  completed: "Completed",
  withdrawn: "Withdrawn (W)",
};

/**
 * University-specific record for one course: enrollment status, the official
 * transcript grade, the B&H local equivalent and the grade's provenance.
 * Rendered only when the student has chosen a university with known rules.
 */
export function UniversityRecord({ course, summary }: { course: Course; summary: CourseGradeSummary }) {
  const record = useAcademicRecord();
  const save = useRepoMutation((repo, patch: Partial<Pick<Course, "enrollment_status" | "official_grade">>) => repo.updateCourse(course.id, patch), {
    invalidate: [qk.courses],
  });
  const rules = record.rules;
  if (!rules) return null;
  const attempt = record.attempts.find((a) => a.id === course.id);
  const resolved = attempt ? resolveGrade(attempt, rules) : null;
  const band = resolved?.letter ? rules.scale.find((b) => b.letter === resolved.letter) : undefined;
  const special = resolved?.letter ? rules.specialGrades.find((g) => g.code === resolved.letter) : undefined;
  const term = record.current?.terms.find((t) => t.semester.id === course.semester_id);

  return (
    <section aria-labelledby="uni-record-heading" className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="uni-record-heading" className="text-[13px] font-medium">
          {rules.shortName} record
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {course.syllabus_version ? <Badge variant="outline">Syllabus {course.syllabus_version}</Badge> : null}
          {course.catalog_source_url ? (
            <a href={course.catalog_source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] text-primary hover:underline">
              Official syllabus <ExternalLink className="size-3" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid gap-1.5">
          <Label htmlFor="uni-status">Enrollment status</Label>
          <Select value={course.enrollment_status} onValueChange={(v) => save.mutate({ enrollment_status: v as Course["enrollment_status"] })}>
            <SelectTrigger id="uni-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(STATUS_LABEL) as Course["enrollment_status"][]).map((k) => (
                <SelectItem key={k} value={k}>
                  {STATUS_LABEL[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="uni-official">Official transcript grade</Label>
          <Select value={course.official_grade ?? "none"} onValueChange={(v) => save.mutate({ official_grade: v === "none" ? null : v })}>
            <SelectTrigger id="uni-official">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Not published yet</SelectItem>
              {rules.scale.map((b) => (
                <SelectItem key={b.letter} value={b.letter}>
                  {b.letter} · {b.coefficient.toFixed(1)}
                </SelectItem>
              ))}
              {rules.specialGrades.map((g) => (
                <SelectItem key={g.code} value={g.code}>
                  {g.code} · {g.label}
                  {g.verified ? "" : " (0.0 points assumed — not confirmed)"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid content-start gap-1">
          <p className="text-[12px] text-muted-foreground">Grade used for GPA</p>
          <p className="flex items-center gap-2 text-[15px] font-medium">
            <span className="font-mono">{resolved?.letter ?? "—"}</span>
            {resolved ? <SourceBadge source={resolved.source} /> : null}
          </p>
          <p className="text-[12px] text-muted-foreground">
            {band
              ? `${band.coefficient.toFixed(1)} points${band.local ? ` · B&H ${band.local}` : ""}${band.passing ? "" : " · not passing"}`
              : special
                ? special.countsInGpa
                  ? special.verified
                    ? "Counts in GPA"
                    : `Counts in GPA as ${(special.coefficient ?? 0).toFixed(1)} — assumed, not confirmed by ${rules.shortName}`
                  : "Not included in GPA"
                : summary.display_percent == null
                  ? "No graded work yet"
                  : ""}
          </p>
        </div>
        <div className="grid content-start gap-1">
          <p className="text-[12px] text-muted-foreground">Semester</p>
          <p className="font-mono text-[15px] font-medium tabular">GPA {term?.term.gpa != null ? term.term.gpa.toFixed(2) : "—"}</p>
          {term ? <HonorsLine honors={term.honors} compact /> : null}
        </div>
      </div>
      <AssumptionInUse assumptions={attempt ? assumptionsInUse([attempt], rules) : []} rules={rules} />
      <p className="text-[11.5px] text-muted-foreground">
        Pass mark {rules.passPercent}%. {rules.rounding.verified ? "" : "Assumption: results aren't rounded before the letter grade (the Study Rules don't say). "}
        The official transcript grade, once set, overrides the calculated one.
      </p>
    </section>
  );
}
