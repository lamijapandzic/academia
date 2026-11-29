"use client";

import * as React from "react";
import { FlaskConical, RotateCcw, Save, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { bandFor, computeCourseGrade, isPassing, requiredForTarget, requiredOnAssessment, type Overrides } from "@/lib/domain/grades";
import type { CourseGradeSummary } from "@/lib/domain/grade-summary";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { HonorsLine } from "@/components/progress/academic-progress";
import { useAcademicRecord } from "@/lib/universities/use-academic-record";
import { ProjectionChart } from "./projection-chart";

/**
 * What-if simulator. Hypothetical scores live only in component state (or in
 * saved scenarios) — they never change the real grades.
 */
export function GradeSimulator({ summary, target, onTargetChange }: { summary: CourseGradeSummary; target: number; onTargetChange: (t: number) => void }) {
  const { course, scheme, categories, assessments, grade } = summary;
  const mode = scheme?.mode ?? "weighted";
  const scale = scheme?.scale ?? [];
  const passPercent = scheme?.pass_percent ?? 50;
  const pending = assessments.filter((a) => a.status === "pending");
  const startAt = Math.round(grade.current_percent ?? 70);

  const [values, setValues] = React.useState<Record<string, number>>(() => Object.fromEntries(pending.map((a) => [a.id, startAt])));
  const [solveFor, setSolveFor] = React.useState<string>(pending[0]?.id ?? "");
  const [scenarioName, setScenarioName] = React.useState("");
  const scenarios = useEntities("grade_scenarios");
  const scenarioMutations = useEntityMutations("grade_scenarios", { created: "Scenario saved", removed: "Scenario deleted" });
  const courseScenarios = (scenarios.data ?? []).filter((s) => s.course_id === course.id);

  const overrides: Overrides = React.useMemo(() => Object.fromEntries(pending.map((a) => [a.id, values[a.id] ?? startAt])), [pending, values, startAt]);
  const simulated = computeCourseGrade({ mode }, categories, assessments, overrides);
  const simPercent = simulated.final_percent ?? simulated.min_possible_percent;
  const simBand = bandFor(simPercent, scale);
  const simPass = isPassing(simPercent, simulated, passPercent);

  const record = useAcademicRecord();
  const { rules: uniRules, evaluate } = record;
  const projected = uniRules ? evaluate({ hypothetical: { [course.id]: simPercent } }) : null;
  const projectedTerm = projected?.terms.find((t) => t.semester.id === course.semester_id);

  const setAll = (v: number) => setValues(Object.fromEntries(pending.map((a) => [a.id, v])));
  const solve = solveFor ? requiredOnAssessment({ mode }, categories, assessments, solveFor, target, overrides) : null;
  const solveName = pending.find((a) => a.id === solveFor)?.name;
  const avgSim = pending.length ? pending.reduce((s, a) => s + (overrides[a.id] ?? 0), 0) / pending.length : null;

  const targets = (scale.length ? [...scale].filter((b) => b.min_percent > 0).sort((a, b) => b.min_percent - a.min_percent) : [90, 80, 70, 60, 50].map((p) => ({ label: `${p}%`, min_percent: p, points: null }))).map((b) => ({
    label: b.label,
    min: b.min_percent,
    req: requiredForTarget(grade, b.min_percent),
  }));

  if (pending.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-5 text-[13px] text-muted-foreground">
        Every assessment is graded, so there is nothing left to simulate. Add upcoming assessments to plan ahead.
      </p>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="grid content-start gap-5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[12px] text-muted-foreground">Set every remaining score to</span>
          <Button size="sm" variant="secondary" onClick={() => setAll(0)}>
            Worst case · 0%
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setAll(Math.round(grade.current_percent ?? 70))}>
            Current average
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setAll(100)}>
            Best case · 100%
          </Button>
        </div>
        <ul className="grid gap-4">
          {pending.map((a) => {
            const v = overrides[a.id] ?? startAt;
            const share = grade.total_weight ? ((simulated.assessments.find((r) => r.id === a.id)?.effective_weight ?? 0) / grade.total_weight) * 100 : 0;
            return (
              <li key={a.id} className="grid gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <Label htmlFor={`sim-${a.id}`} className="truncate">
                    {a.name} <span className="font-normal text-subtle-foreground">· {formatPercent(share)} of grade</span>
                  </Label>
                  <span className="font-mono text-[13px] tabular">{v}%</span>
                </div>
                <Slider id={`sim-${a.id}`} aria-label={`Hypothetical score for ${a.name}`} min={0} max={100} step={1} value={[v]} onValueChange={([n]) => setValues((s) => ({ ...s, [a.id]: n ?? 0 }))} />
              </li>
            );
          })}
        </ul>

        <div className="grid gap-2 rounded-lg border border-border p-3">
          <p className="text-[12.5px] font-medium">Solve for one assessment</p>
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <Select value={solveFor} onValueChange={setSolveFor}>
              <SelectTrigger className="h-8 w-48" aria-label="Assessment to solve for">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pending.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="text-muted-foreground">to finish with</span>
            <Input
              type="number"
              min={0}
              max={100}
              value={target}
              onChange={(e) => onTargetChange(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
              className="h-8 w-20 tabular"
              aria-label="Target final grade (%)"
            />
            <span className="text-muted-foreground">%</span>
          </div>
          {solve ? (
            <p className="text-[13px]" aria-live="polite">
              {solve.status === "secured" ? (
                <>Already secured with the other scores as set — even 0% on {solveName} reaches {target}%.</>
              ) : solve.status === "unreachable" ? (
                <>
                  Not reachable: you would need <span className="font-mono tabular">{formatPercent(solve.required_percent)}</span> on {solveName}. Raise the other scores or lower the target.
                </>
              ) : (
                <>
                  You need <span className="font-mono font-medium tabular">{formatPercent(solve.required_percent, 2)}</span> on {solveName}, with the other remaining scores as set above.
                </>
              )}
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid content-start gap-5">
        <div className="grid grid-cols-3 gap-3 rounded-lg border border-border bg-surface-2/40 p-4">
          <div>
            <p className="text-[11.5px] text-muted-foreground">Simulated final</p>
            <p className="font-mono text-[24px] leading-tight font-medium tabular" aria-live="polite">
              {formatPercent(simPercent)}
            </p>
          </div>
          <div>
            <p className="text-[11.5px] text-muted-foreground">Grade</p>
            <p className="text-[20px] leading-tight font-medium">{simBand?.label ?? "—"}</p>
          </div>
          <div>
            <p className="text-[11.5px] text-muted-foreground">Result</p>
            <p className={cn("text-[14px] leading-8 font-medium", simPass ? "text-success" : "text-danger")}>{simPass == null ? "—" : simPass ? "Pass" : "Fail"}</p>
          </div>
          {projected && record.rules ? (
            <div className="col-span-3 grid gap-2 border-t border-border pt-3 sm:grid-cols-3">
              <div>
                <p className="text-[11.5px] text-muted-foreground">Projected semester GPA</p>
                <p className="font-mono text-[15px] font-medium tabular">{projectedTerm?.term.gpa != null ? projectedTerm.term.gpa.toFixed(2) : "—"}</p>
              </div>
              <div>
                <p className="text-[11.5px] text-muted-foreground">Projected CGPA</p>
                <p className="font-mono text-[15px] font-medium tabular">{projected.cumulative.gpa != null ? projected.cumulative.gpa.toFixed(2) : "—"}</p>
              </div>
              <div>{projectedTerm ? <HonorsLine honors={projectedTerm.honors} compact /> : null}</div>
              <p className="text-[11.5px] text-muted-foreground sm:col-span-3">Hypothetical — uses {record.rules.shortName} rules with your other courses as they stand.</p>
            </div>
          ) : null}
          {simulated.minimums.some((m) => m.status === "failed") ? (
            <p className="col-span-3 text-[12px] text-danger">Fails a minimum-score rule: {simulated.minimums.filter((m) => m.status === "failed").map((m) => `${m.name} needs ${m.min_percent}%`).join(", ")}.</p>
          ) : null}
        </div>

        <ProjectionChart mode={mode} categories={categories} assessments={assessments} target={target} passPercent={passPercent} marker={avgSim == null ? null : { x: avgSim, y: simPercent }} />

        <div className="grid gap-2">
          <p className="text-[12.5px] font-medium">Average needed on all remaining work</p>
          <table className="w-full text-[13px]">
            <caption className="sr-only">Required average on remaining work for each grade</caption>
            <tbody className="divide-y divide-border">
              {targets.map((t) => (
                <tr key={t.label}>
                  <th scope="row" className="py-1.5 text-left font-medium">
                    {t.label} <span className="font-normal text-subtle-foreground">≥ {t.min}%</span>
                  </th>
                  <td className="py-1.5 text-right font-mono tabular">
                    {t.req.status === "secured" ? (
                      <Badge variant="success">Secured</Badge>
                    ) : t.req.status === "unreachable" ? (
                      <Badge variant="outline">Out of reach</Badge>
                    ) : t.req.status === "achievable" ? (
                      formatPercent(t.req.required_percent)
                    ) : t.req.status === "achieved" ? (
                      <Badge variant="success">Achieved</Badge>
                    ) : (
                      <Badge variant="outline">Missed</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid gap-2 rounded-lg border border-border p-3">
          <p className="flex items-center gap-1.5 text-[12.5px] font-medium">
            <FlaskConical className="size-3.5 text-muted-foreground" /> Scenarios
          </p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const name = scenarioName.trim() || `Scenario ${courseScenarios.length + 1}`;
              scenarioMutations.create.mutate({ course_id: course.id, name, overrides, target_percent: target });
              setScenarioName("");
            }}
          >
            <Input value={scenarioName} onChange={(e) => setScenarioName(e.target.value)} placeholder="Name this scenario" className="h-8" aria-label="Scenario name" maxLength={80} />
            <Button type="submit" size="sm" variant="secondary">
              <Save /> Save
            </Button>
          </form>
          {courseScenarios.length ? (
            <table className="w-full text-[13px]">
              <caption className="sr-only">Saved scenarios</caption>
              <thead>
                <tr className="text-[11.5px] text-subtle-foreground">
                  <th className="py-1 text-left font-medium">Scenario</th>
                  <th className="py-1 text-right font-medium">Final</th>
                  <th className="py-1 text-right font-medium">Grade</th>
                  <th className="sr-only">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {courseScenarios.map((s) => {
                  const g = computeCourseGrade({ mode }, categories, assessments, s.overrides);
                  const p = g.final_percent ?? g.min_possible_percent;
                  return (
                    <tr key={s.id}>
                      <td className="py-1.5">
                        <button type="button" className="text-left hover:underline" onClick={() => setValues({ ...s.overrides })}>
                          {s.name}
                        </button>
                      </td>
                      <td className="py-1.5 text-right font-mono tabular">{formatPercent(p)}</td>
                      <td className="py-1.5 text-right">{bandFor(p, scale)?.label ?? "—"}</td>
                      <td className="w-8 py-1.5 text-right">
                        <Button variant="ghost" size="icon-xs" aria-label={`Delete scenario ${s.name}`} onClick={() => scenarioMutations.remove.mutate(s.id)}>
                          <Trash2 />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="text-[12px] text-muted-foreground">Save combinations of scores to compare them side by side. Click a saved scenario to load it.</p>
          )}
          <Button variant="ghost" size="sm" className="w-fit" onClick={() => setAll(startAt)}>
            <RotateCcw /> Reset sliders
          </Button>
        </div>
      </div>
    </div>
  );
}
