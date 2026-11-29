"use client";

import * as React from "react";
import { AlertTriangle, ChartNoAxesColumn, Info, MoreHorizontal, Pencil, Plus, Settings2, Trash2, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { qk, useEntityMutations, useRepoMutation } from "@/lib/data/hooks";
import { rankImpact, requiredForTarget } from "@/lib/domain/grades";
import { daysBetween } from "@/lib/domain/time";
import type { Assessment, AssessmentCategory, Course } from "@/lib/domain/types";
import { ASSESSMENT_KIND_LABEL, formatDate, formatPercent } from "@/lib/format";
import { useGradeBook } from "@/lib/workspace/use-grade-book";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";
import { AssessmentDialog, CategoryDialog, SchemeDialog } from "./grade-dialogs";
import { ScoreInput } from "./score-input";
import { GradeSimulator } from "./simulator";
import { UniversityRecord } from "./university-record";

export function CourseGrades({ course }: { course: Course }) {
  const book = useGradeBook();
  const ws = useWorkspace();
  const summary = book.summaryFor(course.id);
  const [schemeOpen, setSchemeOpen] = React.useState(false);
  const [catDialog, setCatDialog] = React.useState<{ open: boolean; category: AssessmentCategory | null }>({ open: false, category: null });
  const [asDialog, setAsDialog] = React.useState<{ open: boolean; assessment: Assessment | null; categoryId?: string }>({ open: false, assessment: null });
  const [toDelete, setToDelete] = React.useState<{ kind: "category" | "assessment"; id: string; name: string } | null>(null);
  const [target, setTarget] = React.useState<number>(course.target_grade ?? 70);
  const assessmentsM = useEntityMutations("assessments");
  const categoriesM = useEntityMutations("assessment_categories");
  const saveTarget = useRepoMutation((repo, t: number) => repo.updateCourse(course.id, { target_grade: t }), { invalidate: [qk.courses] });

  if (book.isLoading || !summary) return <Skeleton className="h-64" />;
  const { scheme, categories, assessments, grade } = summary;

  if (!scheme) {
    return (
      <>
        <EmptyState
          icon={ChartNoAxesColumn}
          title="Set up grading for this course"
          description="Choose weighted categories or total points and a grade scale. Then add assessments as they're announced and enter results as they come in."
          action={<Button onClick={() => setSchemeOpen(true)}>Set up grading</Button>}
        />
        <SchemeDialog open={schemeOpen} onOpenChange={setSchemeOpen} courseId={course.id} scheme={null} />
      </>
    );
  }

  const req = requiredForTarget(grade, target);
  const weightTotal = categories.filter((c) => !c.is_bonus).reduce((s, c) => s + c.weight, 0);
  const impact = rankImpact(grade, assessments, ws.clock.date, daysBetween).slice(0, 4);
  const byCategory = (id: string) => assessments.filter((a) => a.category_id === id);
  const resultFor = (id: string) => grade.assessments.find((r) => r.id === id);
  const share = (w: number) => (grade.total_weight ? (w / grade.total_weight) * 100 : 0);

  return (
    <div className="grid gap-8">
      {/* Summary */}
      <section aria-label="Grade summary" className="grid gap-4">
        <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-5">
          <Stat
            label={summary.display_kind === "final" ? "Final grade" : "Current average"}
            value={formatPercent(summary.display_percent)}
            hint={summary.display_kind === "final" ? "All assessments graded" : "Average of graded work only"}
            emphasis
          />
          <Stat text label="Grade" value={summary.band?.label ?? "—"} hint={summary.band?.points != null ? `${summary.band.points} grade point${summary.band.points === 1 ? "" : "s"}` : scheme.scale.length ? "No grade points" : "No scale set"} />
          <Stat label="Points banked" value={formatPercent(grade.banked_percent)} hint={`of the whole course · ${formatPercent(share(grade.remaining_weight))} still to come`} />
          <Stat label="Possible range" value={`${formatPercent(grade.min_possible_percent, 0)}–${formatPercent(grade.max_possible_percent, 0)}`} hint="Zero vs. full marks on the rest" />
          <Stat
            text
            label="Status"
            value={summary.passing == null ? "—" : summary.display_kind === "final" ? (summary.passing ? "Passed" : "Not passed") : summary.passing ? "On track" : "At risk"}
            hint={`Pass mark ${scheme.pass_percent}%`}
            tone={summary.passing == null ? undefined : summary.passing ? "success" : "danger"}
          />
        </div>

        {grade.warnings.includes("weights_not_100") && scheme.mode === "weighted" ? (
          <Notice tone="warning">
            Category weights add up to <span className="font-mono tabular">{formatPercent(weightTotal, 2)}</span>, not 100%. Results are normalised to the weights you entered — check them against your syllabus.
          </Notice>
        ) : null}
        {grade.minimums.filter((m) => m.status === "failed").map((m) => (
          <Notice key={m.assessment_id} tone="danger">
            {m.name}: {formatPercent(m.percent)} is below the required minimum of {m.min_percent}%. The course can&apos;t be passed regardless of the overall grade, unless your syllabus allows a resit.
          </Notice>
        ))}

        {/* Target */}
        {grade.remaining_weight > 0 ? (
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2 text-[13.5px]">
              <TrendingUp className="size-4 text-primary" />
              <label htmlFor="grade-target">To finish with</label>
              <Input
                id="grade-target"
                type="number"
                min={0}
                max={100}
                value={target}
                onChange={(e) => setTarget(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                onBlur={() => target !== course.target_grade && saveTarget.mutate(target)}
                className="h-8 w-20 tabular"
              />
              %
            </div>
            <p className="text-[13.5px] text-muted-foreground" aria-live="polite">
              {req.status === "secured" ? (
                <span className="text-success">Already secured — you reach it even with zero on the remaining work.</span>
              ) : req.status === "unreachable" ? (
                <>
                  Out of reach: it would take <span className="font-mono text-foreground tabular">{formatPercent(req.required_percent)}</span> on everything remaining. The most you can still reach is{" "}
                  <span className="font-mono text-foreground tabular">{formatPercent(grade.max_possible_percent)}</span>.
                </>
              ) : (
                <>
                  you need an average of <span className="font-mono font-medium text-foreground tabular">{formatPercent(req.required_percent, 2)}</span> on the remaining {formatPercent(share(grade.remaining_weight))} of the course
                  {req.required_percent_with_bonus != null && grade.bonus_remaining > 0 ? <> ({formatPercent(req.required_percent_with_bonus, 2)} with full bonus)</> : null}.
                </>
              )}
            </p>
          </div>
        ) : null}
      </section>

      {/* Categories */}
      <section aria-labelledby="assessments-heading" className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="assessments-heading" className="text-[13px] font-medium">
            Assessments{" "}
            <span className="font-normal text-muted-foreground">
              · {scheme.mode === "weighted" ? "weighted categories" : "total points"}
              {scheme.mode === "weighted" ? (
                <>
                  {" "}
                  · weights total <span className={cn("font-mono tabular", Math.abs(weightTotal - 100) > 0.001 && "text-warning")}>{formatPercent(weightTotal, 2)}</span>
                </>
              ) : null}
            </span>
          </h2>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSchemeOpen(true)}>
              <Settings2 /> Grading settings
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setCatDialog({ open: true, category: null })}>
              <Plus /> Category
            </Button>
            <Button size="sm" onClick={() => setAsDialog({ open: true, assessment: null })} disabled={categories.length === 0}>
              <Plus /> Assessment
            </Button>
          </div>
        </div>

        {categories.length === 0 ? (
          <EmptyState compact icon={ChartNoAxesColumn} title="No categories yet" description="Add the categories from your syllabus, such as Midterm 35% or Quizzes 10%." action={<Button size="sm" onClick={() => setCatDialog({ open: true, category: null })}>Add a category</Button>} />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border bg-surface">
            {categories.map((c) => {
              const cr = grade.categories.find((x) => x.id === c.id);
              const items = byCategory(c.id);
              return (
                <div key={c.id} className="border-b border-border last:border-b-0">
                  <div className="flex items-center gap-3 bg-surface-2/50 px-4 py-2">
                    <p className="min-w-0 flex-1 truncate text-[13px] font-medium">
                      {c.name}
                      {c.is_bonus ? <Badge variant="info" className="ml-2">Bonus</Badge> : null}
                      {c.drop_lowest ? <Badge variant="neutral" className="ml-2">Drops lowest {c.drop_lowest}</Badge> : null}
                    </p>
                    {scheme.mode === "weighted" ? <span className="font-mono text-[12px] text-muted-foreground tabular">{formatPercent(c.weight, 2)}</span> : null}
                    <span className="w-16 text-right font-mono text-[12.5px] tabular" title="Category average">
                      {formatPercent(cr?.percent ?? null)}
                    </span>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${c.name}`}>
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem onSelect={() => setAsDialog({ open: true, assessment: null, categoryId: c.id })}>
                          <Plus /> Add assessment
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setCatDialog({ open: true, category: c })}>
                          <Pencil /> Edit category
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive onSelect={() => setToDelete({ kind: "category", id: c.id, name: c.name })}>
                          <Trash2 /> Delete…
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  {items.length === 0 ? (
                    <button type="button" onClick={() => setAsDialog({ open: true, assessment: null, categoryId: c.id })} className="w-full px-4 py-2.5 text-left text-[12.5px] text-subtle-foreground hover:text-foreground">
                      {cr?.placeholder ? `No assessments yet — the full ${formatPercent(c.weight)} counts as remaining. ` : ""}Add an assessment…
                    </button>
                  ) : (
                    <ul className="divide-y divide-border">
                      {items.map((a) => {
                        const r = resultFor(a.id);
                        return (
                          <li key={a.id} className={cn("grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 px-4 py-2 sm:grid-cols-[minmax(0,1fr)_110px_80px_auto_auto]", (r?.dropped || a.status === "excused") && "text-subtle-foreground")}>
                            <div className="min-w-0">
                              <p className={cn("truncate text-[13px]", r?.dropped && "line-through")}>{a.name}</p>
                              <p className="truncate text-[11.5px] text-muted-foreground">
                                {ASSESSMENT_KIND_LABEL[a.kind]}
                                {a.due_date ? ` · ${formatDate(a.due_date, { day: "numeric", month: "short" })}` : ""}
                                {a.min_required_percent != null ? ` · min ${a.min_required_percent}%` : ""}
                                {r?.dropped ? " · dropped" : ""}
                                {a.status === "excused" ? " · excused" : ""}
                              </p>
                            </div>
                            <span className="hidden text-right font-mono text-[11.5px] text-subtle-foreground tabular sm:block" title="Share of the final grade">
                              {r && r.effective_weight > 0 ? `${formatPercent(share(r.effective_weight), 2)} of grade` : "—"}
                            </span>
                            <span className="hidden text-right font-mono text-[12.5px] tabular sm:block">{formatPercent(r?.percent ?? null)}</span>
                            {a.status === "excused" ? (
                              <span className="w-[104px] text-right text-[12px]">Excused</span>
                            ) : (
                              <ScoreInput
                                assessment={a}
                                onCommit={(v) => assessmentsM.update.mutate({ id: a.id, patch: v })}
                              />
                            )}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${a.name}`}>
                                  <MoreHorizontal />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem onSelect={() => setAsDialog({ open: true, assessment: a })}>
                                  <Pencil /> Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem onSelect={() => assessmentsM.update.mutate({ id: a.id, patch: { status: a.status === "excused" ? "pending" : "excused", earned_points: null } })}>
                                  <Info /> {a.status === "excused" ? "Un-excuse" : "Mark excused"}
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem destructive onSelect={() => setToDelete({ kind: "assessment", id: a.id, name: a.name })}>
                                  <Trash2 /> Delete…
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <p className="text-[11.5px] text-muted-foreground">
          Type a score as points (<span className="font-mono">17</span>), a fraction (<span className="font-mono">17/20</span>) or a percentage (<span className="font-mono">85%</span>). Clear it to mark as not graded.
        </p>
      </section>

      {/* Impact */}
      {impact.length ? (
        <section aria-labelledby="impact-heading" className="grid gap-3">
          <h2 id="impact-heading" className="text-[13px] font-medium">
            Where effort counts most
          </h2>
          <ul className="grid gap-2 md:grid-cols-2">
            {impact.map((i) => (
              <li key={i.assessment_id} className="rounded-lg border border-border bg-surface p-3">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate text-[13px] font-medium">{i.name}</p>
                  <Tooltip content="Final-grade points gained for every 10 extra points on this assessment">
                    <span className="font-mono text-[12px] text-muted-foreground tabular">+{formatPercent(i.points_per_10, 2).replace("%", "")} pts / +10%</span>
                  </Tooltip>
                </div>
                <ul className="mt-1.5 grid gap-0.5 text-[12px] text-muted-foreground">
                  {i.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <p className="text-[11.5px] text-muted-foreground">Ranked by minimum-score rules first, then weight, then how soon each is due. This is arithmetic about your grade, not a prediction of how hard each assessment is.</p>
        </section>
      ) : null}

      <UniversityRecord course={course} summary={summary} />

      {/* Simulator */}
      <section aria-labelledby="sim-heading" className="grid gap-3">
        <div>
          <h2 id="sim-heading" className="text-[13px] font-medium">
            What-if simulator
          </h2>
          <p className="text-[12.5px] text-muted-foreground">Try hypothetical scores for upcoming assessments. Nothing here changes your recorded grades.</p>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4 sm:p-5">
          <GradeSimulator key={assessments.filter((a) => a.status === "pending").map((a) => a.id).join()} summary={summary} target={target} onTargetChange={setTarget} />
        </div>
      </section>

      <SchemeDialog open={schemeOpen} onOpenChange={setSchemeOpen} courseId={course.id} scheme={scheme} />
      <CategoryDialog open={catDialog.open} onOpenChange={(open) => setCatDialog((d) => ({ ...d, open }))} courseId={course.id} category={catDialog.category} mode={scheme.mode} nextPosition={categories.length} />
      <AssessmentDialog
        open={asDialog.open}
        onOpenChange={(open) => setAsDialog((d) => ({ ...d, open }))}
        courseId={course.id}
        categories={categories}
        assessment={asDialog.assessment}
        defaultCategoryId={asDialog.categoryId}
        nextPosition={assessments.length}
        assessments={assessments}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        destructive
        title={`Delete ${toDelete?.name ?? ""}?`}
        description={toDelete?.kind === "category" ? "The category and all of its assessments and results will be deleted." : "This assessment and its result will be deleted. Linked tasks are kept."}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!toDelete) return;
          if (toDelete.kind === "category") await categoriesM.remove.mutateAsync(toDelete.id);
          else await assessmentsM.remove.mutateAsync(toDelete.id);
        }}
      />
    </div>
  );
}

function Stat({ label, value, hint, emphasis, tone, text }: { label: string; value: string; hint?: string; emphasis?: boolean; tone?: "success" | "danger"; text?: boolean }) {
  return (
    <div className="grid content-start gap-0.5 bg-surface p-3.5">
      <p className="text-[11.5px] text-muted-foreground">{label}</p>
      <p className={cn("leading-tight font-medium", text ? "" : "font-mono tabular", emphasis ? "text-[24px]" : "text-[18px]", tone === "success" && "text-success", tone === "danger" && "text-danger")}>{value}</p>
      {hint ? <p className="text-[11px] text-subtle-foreground">{hint}</p> : null}
    </div>
  );
}

function Notice({ tone, children }: { tone: "warning" | "danger"; children: React.ReactNode }) {
  return (
    <p role="status" className={cn("flex items-start gap-2 rounded-md border px-3 py-2 text-[12.5px]", tone === "warning" ? "border-warning/30 bg-warning/8 text-foreground" : "border-danger/30 bg-danger/8 text-foreground")}>
      <AlertTriangle className={cn("mt-0.5 size-3.5 shrink-0", tone === "warning" ? "text-warning" : "text-danger")} />
      <span>{children}</span>
    </p>
  );
}
