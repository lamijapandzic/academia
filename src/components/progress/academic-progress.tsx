"use client";

import * as React from "react";
import Link from "next/link";
import { Award, ExternalLink, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { CourseDot } from "@/components/academic/course-dot";
import { AssumptionInUse, AssumptionsList } from "./assumptions";
import { assumptionsInUse, resolveGrade, type GradeSource, type HonorsStatus } from "@/lib/universities/academic-record";
import { useAcademicRecord } from "@/lib/universities/use-academic-record";
import { useCurricula } from "@/lib/universities/use-catalog";
import type { UniversityRules } from "@/lib/universities/types";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { formatNumber, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export const SOURCE_LABEL: Record<GradeSource, string> = {
  official: "Official",
  calculated: "Calculated",
  projected: "Projected",
  hypothetical: "Hypothetical",
  none: "No grade yet",
};
const SOURCE_VARIANT: Record<GradeSource, "success" | "info" | "warning" | "neutral" | "outline"> = {
  official: "success",
  calculated: "info",
  projected: "warning",
  hypothetical: "neutral",
  none: "outline",
};

export function SourceBadge({ source }: { source: GradeSource }) {
  return <Badge variant={SOURCE_VARIANT[source]}>{SOURCE_LABEL[source]}</Badge>;
}

export function HonorsLine({ honors, compact }: { honors: HonorsStatus; compact?: boolean }) {
  if (honors.status === "eligible")
    return (
      <div className="grid gap-1">
        <p className="flex items-center gap-1.5 text-[13.5px] font-medium text-success">
          <Award className="size-4" /> On track for the {honors.list.label}
        </p>
        {!compact && honors.reasons.map((r) => <p key={r} className="text-[12px] text-muted-foreground">{r}</p>)}
      </div>
    );
  if (honors.status === "not_confirmed")
    return (
      <div className="grid gap-1">
        <p className="text-[13.5px] font-medium">Eligibility not yet confirmed</p>
        {!compact && honors.reasons.map((r) => <p key={r} className="text-[12px] text-muted-foreground">{r}</p>)}
      </div>
    );
  return (
    <div className="grid gap-1">
      <p className="text-[13.5px] font-medium text-muted-foreground">Not on an honour list this semester</p>
      {!compact && honors.reasons.map((r) => <p key={r} className="text-[12px] text-muted-foreground">{r}</p>)}
    </div>
  );
}

export function AcademicProgress() {
  const ws = useWorkspace();
  const record = useAcademicRecord();
  const curricula = useCurricula(ws.profile?.university_id);
  const [hypo, setHypo] = React.useState<Record<string, number>>({});

  if (record.isLoading) return <Skeleton className="h-96" />;
  const rules = record.rules;
  if (!rules || !record.current) {
    return (
      <>
        <PageHeader title="Academic progress" />
        <EmptyState
          icon={TrendingUp}
          title="Choose your university to track official academic progress"
          description="Standing, honours and CGPA follow each university's own rules. The International University of Sarajevo is supported first. You can still see grades and a general GPA on the Grades page."
          action={
            <div className="flex justify-center gap-2">
              <Button asChild>
                <Link href="/settings?tab=academic">Choose university</Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/grades">Grades</Link>
              </Button>
            </div>
          }
        />
      </>
    );
  }

  const sem = ws.currentSemester;
  const now = record.current;
  const forecast = Object.keys(hypo).length ? record.evaluate({ hypothetical: hypo }) : now;
  const termNow = now.terms.find((t) => t.semester.id === sem?.id);
  const termForecast = forecast?.terms.find((t) => t.semester.id === sem?.id);
  const semAttempts = record.attempts.filter((a) => a.term_id === sem?.id);
  const inProgress = semAttempts.filter((a) => a.status === "in_progress" && !a.official_grade);
  const curriculum = curricula.data?.curricula.find((c) => c.id === ws.profile?.curriculum_ref);
  const required = curriculum?.total_ects ?? 240;
  const assumed = assumptionsInUse(record.attempts, rules);

  return (
    <>
      <PageHeader
        title="Academic progress"
        description={
          <>
            Calculated with the {rules.name} rules for undergraduate studies. {rules.disclaimer.split(". ").slice(1).join(". ")}
          </>
        }
      />
      <div className="grid gap-8">
        <AssumptionInUse assumptions={assumed} rules={rules} />
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-5">
          <Stat label={`${sem?.name ?? "Semester"} GPA`} value={formatNumber(termNow?.term.gpa ?? null)} hint={termNow?.term.provisional ? "Includes projected grades" : "From recorded grades"} />
          <Stat label="CGPA" value={formatNumber(now.officialCumulative.gpa)} hint="Official and fully calculated grades only" />
          <Stat label="Projected CGPA" value={formatNumber(now.cumulative.gpa)} hint="Includes courses in progress" />
          <Stat label="Earned ECTS" value={`${formatNumber(now.officialCumulative.earnedCredits, 1)}`} hint={`of ${formatNumber(now.cumulative.registeredCredits, 1)} registered · ${formatNumber(now.cumulative.gpaCredits, 1)} GPA-eligible`} />
          <Stat
            label="Standing"
            value={now.standing.current.label}
            hint={now.standing.next ? `${formatNumber(now.standing.creditsToNext, 1)} ECTS to ${now.standing.next.label.toLowerCase()}` : "Highest standing"}
            text
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-labelledby="honors-h" className="grid content-start gap-3 rounded-lg border border-border bg-surface p-4">
            <h2 id="honors-h" className="text-[13px] font-medium">
              Dean&apos;s and Rector&apos;s list · {sem?.name}
            </h2>
            {termNow ? <HonorsLine honors={termNow.honors} /> : <p className="text-[13px] text-muted-foreground">No courses in the current semester yet.</p>}
            <p className="text-[11.5px] text-subtle-foreground">
              Dean&apos;s list: semester GPA {rules.honors.lists.find((l) => l.key === "dean")?.minGpa.toFixed(2)}–{rules.honors.lists.find((l) => l.key === "dean")?.maxGpa.toFixed(2)}; Rector&apos;s list: {rules.honors.lists.find((l) => l.key === "rector")?.minGpa.toFixed(2)}–4.00; CGPA ≥ {rules.honors.minCgpa.toFixed(2)}, at least {rules.honors.minSemesterCredits} ECTS completed that semester and no F. {rules.honors.note}
            </p>
          </section>
          <section aria-labelledby="grad-h" className="grid content-start gap-3 rounded-lg border border-border bg-surface p-4">
            <h2 id="grad-h" className="text-[13px] font-medium">
              Toward graduation
            </h2>
            <div className="flex items-baseline justify-between text-[13px]">
              <span className="font-mono tabular">
                {formatNumber(now.officialCumulative.earnedCredits, 1)} / {required} ECTS
              </span>
              <span className="text-muted-foreground">{curriculum ? curriculum.program_title : "Typical 4-year program (240 ECTS)"}</span>
            </div>
            <Progress value={(now.officialCumulative.earnedCredits / required) * 100} aria-label="Credits toward graduation" />
            <p className="text-[12px] text-muted-foreground">
              Standard workload: {rules.workload.semesterCredits} ECTS per semester, {rules.workload.yearCredits} per year. Graduation also requires your program&apos;s specific courses, internship and electives — check your curriculum.
            </p>
            {rules.extraLoad ? (
              <p className="text-[12px] text-muted-foreground">
                <span className="font-medium text-foreground">Additional courses: </span>
                {now.extraLoadEligible == null ? "Eligibility not yet confirmed (no CGPA yet). " : now.extraLoadEligible ? "Your CGPA meets the threshold to apply. " : `Requires a CGPA of at least ${rules.extraLoad.minCgpa}. `}
                {rules.extraLoad.note}
              </p>
            ) : null}
          </section>
        </div>

        {semAttempts.length ? (
          <section aria-labelledby="compare-h" className="grid gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="compare-h" className="text-[13px] font-medium">
                Courses this semester
              </h2>
              <p className="flex flex-wrap gap-1.5 text-[11.5px] text-muted-foreground">
                {(["official", "calculated", "projected"] as GradeSource[]).map((s) => (
                  <SourceBadge key={s} source={s} />
                ))}
              </p>
            </div>
            <CourseComparison rules={rules} attempts={semAttempts} />
          </section>
        ) : null}

        {inProgress.length ? (
          <section aria-labelledby="forecast-h" className="grid gap-3 rounded-lg border border-border bg-surface p-4 sm:p-5">
            <div>
              <h2 id="forecast-h" className="text-[13px] font-medium">
                GPA forecast
              </h2>
              <p className="text-[12.5px] text-muted-foreground">Try final results for courses in progress. Hypothetical — nothing here changes your recorded grades.</p>
            </div>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
              <ul className="grid gap-4">
                {inProgress.map((a) => {
                  const v = hypo[a.id] ?? Math.round(a.percent ?? 70);
                  const g = resolveGrade(a, rules, v);
                  return (
                    <li key={a.id} className="grid gap-2">
                      <div className="flex items-baseline justify-between gap-3 text-[13px]">
                        <label htmlFor={`fc-${a.id}`} className="truncate">
                          {a.title} <span className="text-subtle-foreground">· {a.credits ?? "?"} ECTS</span>
                        </label>
                        <span className="font-mono tabular">
                          {v}% · {g.letter}
                        </span>
                      </div>
                      <Slider id={`fc-${a.id}`} aria-label={`Hypothetical final result for ${a.title}`} min={0} max={100} step={1} value={[v]} onValueChange={([n]) => setHypo((h) => ({ ...h, [a.id]: n ?? 0 }))} />
                    </li>
                  );
                })}
                <Button variant="ghost" size="sm" className="w-fit" onClick={() => setHypo({})}>
                  Reset to projections
                </Button>
              </ul>
              <div className="grid content-start gap-3 rounded-lg bg-surface-2/50 p-4">
                <ForecastRow label="Semester GPA" value={termForecast?.term.gpa ?? null} />
                <ForecastRow label="CGPA" value={forecast?.cumulative.gpa ?? null} />
                <ForecastRow label="ECTS earned this semester" value={termForecast?.term.earnedCredits ?? null} decimals={1} />
                {termForecast ? <HonorsLine honors={termForecast.honors} compact /> : null}
              </div>
            </div>
          </section>
        ) : null}

        {now.terms.length ? (
          <section aria-labelledby="hist-h" className="grid gap-3">
            <h2 id="hist-h" className="text-[13px] font-medium">
              Semester history
            </h2>
            <div className="overflow-x-auto rounded-lg border border-border bg-surface">
              <table className="w-full min-w-[640px] text-[13px]">
                <thead>
                  <tr className="border-b border-border text-[11.5px] text-subtle-foreground">
                    <th className="px-4 py-2 text-left font-medium">Semester</th>
                    <th className="px-3 py-2 text-right font-medium">Registered</th>
                    <th className="px-3 py-2 text-right font-medium">Earned</th>
                    <th className="px-3 py-2 text-right font-medium">GPA</th>
                    <th className="px-3 py-2 text-right font-medium">CGPA to date</th>
                    <th className="px-4 py-2 text-left font-medium">Honours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {now.terms.map((t) => (
                    <tr key={t.semester.id}>
                      <td className="px-4 py-2.5">{t.semester.name}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(t.term.registeredCredits, 1)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(t.term.earnedCredits, 1)}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular">
                        {formatNumber(t.term.gpa)}
                        {t.term.provisional ? <span className="ml-1 font-sans text-[11px] text-subtle-foreground">proj.</span> : null}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular">{formatNumber(t.cumulativeToDate.gpa)}</td>
                      <td className="px-4 py-2.5 text-[12.5px]">
                        {t.honors.status === "eligible" ? t.honors.list.label.split(" (")[0] : t.honors.status === "not_confirmed" ? <span className="text-muted-foreground">Not confirmed</span> : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {now.cumulative.replacedAttempts ? (
              <p className="text-[12px] text-muted-foreground">
                {now.cumulative.replacedAttempts} earlier attempt{now.cumulative.replacedAttempts === 1 ? " is" : "s are"} replaced by a later grade for the same course in your CGPA.
              </p>
            ) : null}
          </section>
        ) : null}

        <section aria-labelledby="src-h" className="grid gap-2 text-[12px] text-muted-foreground">
          <h2 id="src-h" className="text-[12.5px] font-medium text-foreground">
            Rules and sources
          </h2>
          <ul className="grid gap-1">
            {rules.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
                  {s.title}
                  {s.reference ? ` (${s.reference})` : ""} <ExternalLink className="size-3" />
                </a>{" "}
                · checked {s.verified_at}
              </li>
            ))}
          </ul>
        </section>
        <AssumptionsList rules={rules} />
      </div>
    </>
  );
}

function CourseComparison({ rules, attempts }: { rules: UniversityRules; attempts: ReturnType<typeof useAcademicRecord>["attempts"] }) {
  const ws = useWorkspace();
  const pass = rules.passPercent;
  return (
    <ul className="grid gap-3 rounded-lg border border-border bg-surface p-4" aria-label="Course results compared">
      {attempts.map((a) => {
        const g = resolveGrade(a, rules);
        const course = ws.courses.find((c) => c.id === a.id);
        const pct = a.percent;
        return (
          <li key={a.id} className="grid gap-1.5 sm:grid-cols-[minmax(0,220px)_1fr_auto] sm:items-center sm:gap-4">
            <Link href={`/courses/${a.id}?tab=grades`} className="flex min-w-0 items-center gap-2 text-[13px] hover:underline">
              {course ? <CourseDot color={course.color} /> : null}
              <span className="truncate">{a.title}</span>
            </Link>
            <div className="relative h-2.5 rounded-full bg-surface-2" role="img" aria-label={`${a.title}: ${pct == null ? "no result yet" : formatPercent(pct)}, pass mark ${pass}%`}>
              {pct != null ? <div className={cn("h-full rounded-full", g.passed === false ? "bg-danger" : "bg-primary")} style={{ width: `${Math.min(100, pct)}%` }} /> : null}
              <span className="absolute -top-1 h-4.5 w-0.5 rounded bg-warning" style={{ left: `${pass}%` }} aria-hidden />
            </div>
            <div className="flex items-center gap-2 text-[12.5px]">
              <span className="w-14 text-right font-mono tabular">{a.status === "withdrawn" ? "—" : formatPercent(pct)}</span>
              <span className="w-10 font-medium">{g.letter ?? "—"}</span>
              <span className="w-16 text-[11px] text-muted-foreground">{g.band?.local ? `BiH ${g.band.local.numeric}` : ""}</span>
              <SourceBadge source={g.source} />
            </div>
          </li>
        );
      })}
      <li className="text-[11px] text-subtle-foreground">Amber line: pass mark ({pass}%).</li>
    </ul>
  );
}

function Stat({ label, value, hint, text }: { label: string; value: string; hint?: string; text?: boolean }) {
  return (
    <div className="grid content-start gap-0.5 bg-surface p-4">
      <p className="text-[11.5px] text-muted-foreground">{label}</p>
      <p className={cn("text-[22px] leading-tight font-medium", !text && "font-mono tabular")}>{value}</p>
      {hint ? <p className="text-[11px] text-subtle-foreground">{hint}</p> : null}
    </div>
  );
}

function ForecastRow({ label, value, decimals = 2 }: { label: string; value: number | null; decimals?: number }) {
  return (
    <div className="flex items-baseline justify-between text-[13px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono text-[17px] font-medium tabular" aria-live="polite">
        {formatNumber(value, decimals)}
      </span>
    </div>
  );
}
