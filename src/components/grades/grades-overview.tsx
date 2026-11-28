"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ChartNoAxesColumn } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseDot } from "@/components/academic/course-dot";
import { requiredFutureGpa } from "@/lib/domain/grades";
import { formatNumber, formatPercent } from "@/lib/format";
import { useGradeBook } from "@/lib/workspace/use-grade-book";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

export function GradesOverview() {
  const ws = useWorkspace();
  const book = useGradeBook();
  const [targetGpa, setTargetGpa] = React.useState("");
  const [futureCredits, setFutureCredits] = React.useState("30");

  if (book.isLoading) return <Skeleton className="h-96" />;
  const sem = ws.currentSemester;
  const current = sem ? book.bySemester.find((s) => s.semester.id === sem.id) : null;
  const rows = book.summaries.filter((s) => s.course.semester_id === sem?.id && !s.course.is_archived);

  // GPA is only meaningful when all counted courses share a grade-point scale.
  const scaleMax = new Set(book.summaries.filter((s) => s.gpa_eligible).map((s) => Math.max(...(s.scheme?.scale ?? []).map((b) => b.points ?? 0))));
  const mixedScales = scaleMax.size > 1;
  const forecast = targetGpa ? requiredFutureGpa(book.cumulative, Number(targetGpa), Number(futureCredits) || 0) : null;
  const maxPoints = [...scaleMax][0] ?? 4;
  const semestersWithGpa = book.bySemester.filter((s) => s.gpa.gpa != null || s.gpa.unweighted != null).sort((a, b) => a.semester.start_date.localeCompare(b.semester.start_date));

  return (
    <>
      <PageHeader title="Grades" description="Results across your courses, calculated exactly from what you've entered. Open a course to enter scores or use the what-if simulator." />
      {!sem ? (
        <EmptyState icon={ChartNoAxesColumn} title="No semester yet" description="Create a semester and courses to start tracking grades." />
      ) : (
        <div className="grid gap-8">
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-4">
            <Stat label={`${sem.name} GPA`} value={formatNumber(current?.gpa.gpa ?? current?.gpa.unweighted ?? null)} hint={current?.provisional ? "Provisional — includes courses in progress" : current?.gpa.gpa != null ? "Credit-weighted" : "Add credits and a scale with grade points"} />
            <Stat label="Cumulative GPA" value={formatNumber(book.cumulative.gpa ?? book.cumulative.unweighted)} hint={book.cumulative.provisional ? "Provisional" : `${formatNumber(book.cumulative.credits_counted, 1)} credits counted`} />
            <Stat label="Courses graded" value={`${rows.filter((r) => r.display_kind !== "none").length} / ${rows.length}`} hint="This semester" />
            <Stat label="At risk" value={String(rows.filter((r) => r.passing === false).length)} hint="Below the pass mark or a minimum rule" tone={rows.some((r) => r.passing === false) ? "danger" : undefined} />
          </div>

          {mixedScales ? (
            <p role="status" className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/8 px-3 py-2 text-[12.5px]">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
              Your courses use grade scales with different maximum points, so a combined GPA mixes units. Use the same scale for all courses to compare them.
            </p>
          ) : null}

          <section aria-labelledby="sem-courses" className="grid gap-3">
            <h2 id="sem-courses" className="text-[13px] font-medium">
              {sem.name}
            </h2>
            {rows.length === 0 ? (
              <EmptyState compact icon={ChartNoAxesColumn} title="No courses in this semester" />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border bg-surface">
                <table className="w-full min-w-[640px] text-[13px]">
                  <thead>
                    <tr className="border-b border-border text-[11.5px] text-subtle-foreground">
                      <th className="px-4 py-2 text-left font-medium">Course</th>
                      <th className="px-3 py-2 text-right font-medium">Result</th>
                      <th className="px-3 py-2 text-left font-medium">Grade</th>
                      <th className="px-3 py-2 text-right font-medium">Banked</th>
                      <th className="px-3 py-2 text-right font-medium">Remaining</th>
                      <th className="px-3 py-2 text-right font-medium">Credits</th>
                      <th className="px-4 py-2 text-left font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.map((r) => (
                      <tr key={r.course.id} className="hover:bg-surface-hover">
                        <td className="px-4 py-2.5">
                          <Link href={`/courses/${r.course.id}?tab=grades`} className="flex items-center gap-2.5 font-medium hover:underline">
                            <CourseDot color={r.course.color} className="size-2.5" />
                            {r.course.name}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular">
                          {formatPercent(r.display_percent)}
                          {r.display_kind === "current" ? <span className="ml-1 font-sans text-[11px] text-subtle-foreground">so far</span> : null}
                        </td>
                        <td className="px-3 py-2.5">{r.band?.label ?? "—"}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-muted-foreground tabular">{r.scheme ? formatPercent(r.grade.banked_percent) : "—"}</td>
                        <td className="px-3 py-2.5 text-right font-mono text-muted-foreground tabular">{r.scheme && r.grade.total_weight ? formatPercent((r.grade.remaining_weight / r.grade.total_weight) * 100) : "—"}</td>
                        <td className="px-3 py-2.5 text-right font-mono tabular">{r.course.credits ?? "—"}</td>
                        <td className="px-4 py-2.5">
                          {!r.scheme ? (
                            <Link href={`/courses/${r.course.id}?tab=grades`} className="text-[12px] text-muted-foreground hover:text-foreground">
                              Set up grading →
                            </Link>
                          ) : r.scheme.pass_fail ? (
                            <Badge variant="neutral">Pass/fail</Badge>
                          ) : r.passing == null ? (
                            <Badge variant="outline">No results</Badge>
                          ) : r.passing ? (
                            <Badge variant="success">{r.display_kind === "final" ? "Passed" : "On track"}</Badge>
                          ) : (
                            <Badge variant="danger">{r.display_kind === "final" ? "Not passed" : "At risk"}</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section aria-labelledby="forecast" className="grid content-start gap-3 rounded-lg border border-border bg-surface p-4">
              <h2 id="forecast" className="text-[13px] font-medium">
                GPA forecast
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-[13px]">
                <label htmlFor="target-gpa">Target cumulative GPA</label>
                <Input id="target-gpa" type="number" min={0} step={0.1} value={targetGpa} onChange={(e) => setTargetGpa(e.target.value)} placeholder={String(maxPoints === 4 ? 3.5 : maxPoints * 0.85)} className="h-8 w-20 tabular" />
                <label htmlFor="future-credits">over the next</label>
                <Input id="future-credits" type="number" min={0} step={1} value={futureCredits} onChange={(e) => setFutureCredits(e.target.value)} className="h-8 w-20 tabular" />
                <span>credits</span>
              </div>
              <p className="text-[13px] text-muted-foreground" aria-live="polite">
                {!targetGpa ? (
                  "Enter a target to see the average you'd need in future courses."
                ) : forecast == null ? (
                  "Enter how many credits you still plan to take."
                ) : forecast > maxPoints ? (
                  <>
                    Not reachable within {futureCredits} credits — it would need a GPA of <span className="font-mono text-foreground tabular">{formatNumber(forecast)}</span>.
                  </>
                ) : forecast <= 0 ? (
                  "Already secured with your current results."
                ) : (
                  <>
                    You&apos;d need an average of <span className="font-mono font-medium text-foreground tabular">{formatNumber(forecast)}</span> across those credits (current: {formatNumber(book.cumulative.gpa)} over {formatNumber(book.cumulative.credits_counted, 1)} credits).
                  </>
                )}
              </p>
            </section>

            <section aria-labelledby="by-semester" className="grid content-start gap-3 rounded-lg border border-border bg-surface p-4">
              <h2 id="by-semester" className="text-[13px] font-medium">
                By semester
              </h2>
              {semestersWithGpa.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">GPA appears once courses have credits, a grade scale with points, and results.</p>
              ) : (
                <ul className="grid gap-2.5">
                  {semestersWithGpa.map((s) => {
                    const v = s.gpa.gpa ?? s.gpa.unweighted ?? 0;
                    return (
                      <li key={s.semester.id} className="grid grid-cols-[minmax(0,140px)_1fr_auto] items-center gap-3 text-[13px]">
                        <span className="truncate">{s.semester.name}</span>
                        <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                          <div className={cn("h-full rounded-full", s.provisional ? "bg-secondary-accent" : "bg-primary")} style={{ width: `${Math.min(100, (v / maxPoints) * 100)}%` }} />
                        </div>
                        <span className="font-mono tabular">
                          {formatNumber(v)}
                          {s.provisional ? <span className="ml-1 font-sans text-[11px] text-subtle-foreground">prov.</span> : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "danger" }) {
  return (
    <div className="grid content-start gap-0.5 bg-surface p-4">
      <p className="text-[11.5px] text-muted-foreground">{label}</p>
      <p className={cn("font-mono text-[24px] leading-tight font-medium tabular", tone === "danger" && "text-danger")}>{value}</p>
      {hint ? <p className="text-[11px] text-subtle-foreground">{hint}</p> : null}
    </div>
  );
}
