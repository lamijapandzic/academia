"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookOpen, CalendarClock, FileQuestion, Layers, Route } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseDot } from "@/components/academic/course-dot";
import { revisionPlan, type Readiness } from "@/lib/domain/productivity";
import { formatDuration } from "@/lib/domain/time";
import { formatDate, formatPercent } from "@/lib/format";
import { useStudyContext, type ExamInsight } from "@/lib/workspace/use-study-context";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

const LABEL_VARIANT: Record<Readiness["label"], "neutral" | "danger" | "warning" | "info" | "success"> = {
  "not enough data": "neutral",
  "at risk": "danger",
  "getting there": "warning",
  "on track": "info",
  "well prepared": "success",
};

/** Upcoming exams with countdowns, explained readiness estimates and day-by-day revision plans. */
export function ExamCenter() {
  const ws = useWorkspace();
  const ctx = useStudyContext();
  const params = useSearchParams();
  const [openId, setOpenId] = React.useState<string | null>(params.get("exam"));
  const selected = ctx.exams.find((e) => e.assessment.id === openId) ?? ctx.exams[0] ?? null;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Exam Center"
        description="Countdowns, readiness and revision plans for your upcoming exams. Readiness is an explained estimate from your own study time, practice and mastery — not a grade prediction."
        actions={
          <Button asChild variant="secondary">
            <Link href="/planner">
              <Route /> Plan preparation
            </Link>
          </Button>
        }
      />
      {ctx.loading ? (
        <Skeleton className="h-64" />
      ) : !ctx.exams.length ? (
        <EmptyState icon={BookOpen} title="No exams in the next 60 days" description="Exams come from assessments of type exam or midterm with a date, in each course's Grades tab." />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <ul className="grid content-start gap-2" aria-label="Upcoming exams">
            {ctx.exams.map((e) => (
              <li key={e.assessment.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(e.assessment.id)}
                  aria-current={selected?.assessment.id === e.assessment.id}
                  className={cn("grid w-full gap-1 rounded-lg border bg-surface p-3 text-left hover:bg-surface-hover", selected?.assessment.id === e.assessment.id ? "border-primary" : "border-border")}
                >
                  <span className="flex items-center gap-2 text-[13.5px] font-medium">
                    <CourseDot color={e.course.color} /> {e.assessment.name}
                  </span>
                  <span className="text-[12px] text-muted-foreground">
                    {e.course.name} · {formatDate(e.assessment.due_date!, { weekday: "short", day: "numeric", month: "short" })}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={cn("font-mono text-[13px] tabular", e.days <= 3 && "text-danger")}>{e.days === 0 ? "Today" : e.days === 1 ? "Tomorrow" : `${e.days} days`}</span>
                    <Badge variant={LABEL_VARIANT[e.readiness.label]}>{e.readiness.label}</Badge>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected ? <ExamDetail exam={selected} today={ws.clock.date} /> : null}
        </div>
      )}
    </div>
  );
}

function ExamDetail({ exam: e, today }: { exam: ExamInsight; today: string }) {
  const plan = revisionPlan(today, e.assessment.due_date!, e.concepts);
  const r = e.readiness;
  return (
    <section className="grid content-start gap-5" aria-label={`${e.assessment.name} details`}>
      <div className="grid gap-1">
        <h2 className="text-[20px] font-semibold tracking-[-0.01em]">{e.assessment.name}</h2>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <CourseDot color={e.course.color} /> {e.course.name}
          </span>
          <span className="flex items-center gap-1">
            <CalendarClock className="size-3.5" /> {formatDate(e.assessment.due_date!, { weekday: "long", day: "numeric", month: "long" })}
            {e.assessment.due_time ? ` · ${e.assessment.due_time}` : ""}
          </span>
          {e.assessment.location ? <span>{e.assessment.location}</span> : null}
          {e.weight != null ? <span>{formatPercent(e.weight, 0)} of the grade</span> : null}
        </p>
      </div>

      <div className="grid gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-wrap items-baseline gap-3">
          <p className="text-[12px] text-muted-foreground">Readiness estimate</p>
          <p className="font-mono text-[28px] leading-none font-semibold tabular">{r.score == null ? "—" : `${Math.round(r.score * 100)}%`}</p>
          <Badge variant={LABEL_VARIANT[r.label]}>{r.label}</Badge>
        </div>
        <ul className="grid gap-2" aria-label="How it's calculated">
          {r.factors.map((f) => (
            <li key={f.name} className="grid grid-cols-[minmax(0,1fr)_120px_70px] items-center gap-3 text-[12.5px]">
              <span>
                {f.name} <span className="text-muted-foreground">({Math.round(f.weight * 100)}% weight)</span>
              </span>
              <Progress value={(f.ratio ?? 0) * 100} aria-label={f.name} />
              <span className="text-right font-mono tabular">{f.value}</span>
            </li>
          ))}
        </ul>
        <p className="text-[11.5px] text-subtle-foreground">
          Factors without data are left out and the rest re-weighted. Preparation target: {formatDuration(e.targetMinutes)} ({formatDuration(e.studiedMinutes)} studied, {formatDuration(e.plannedMinutes)} planned).
        </p>
        {r.advice.length ? (
          <ul className="grid gap-1 border-t border-border pt-3 text-[13px]" aria-label="What to do next">
            {r.advice.map((a) => (
              <li key={a}>• {a}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap gap-2 pt-1">
          <Button asChild size="sm" variant="secondary">
            <Link href={`/courses/${e.course.id}?tab=practice`}>
              <FileQuestion /> Practice
            </Link>
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link href={`/courses/${e.course.id}?tab=flashcards`}>
              <Layers /> Flashcards
            </Link>
          </Button>
          <Button asChild size="sm" variant="secondary">
            <Link href="/planner">
              <Route /> Plan study time
            </Link>
          </Button>
        </div>
      </div>

      {plan.length ? (
        <section className="grid gap-2" aria-labelledby="rev-h">
          <h3 id="rev-h" className="text-[13px] font-medium">
            Revision plan
          </h3>
          <p className="text-[12px] text-muted-foreground">{e.concepts.length ? "Weakest concepts first, each revisited before the exam; the last day is a timed mock." : "Add concepts on the course's Knowledge Map to get a topic-by-topic plan."}</p>
          <ol className="grid gap-1.5">
            {plan.map((d) => (
              <li key={d.date} className="flex items-start gap-3 rounded-md border border-border bg-surface px-3 py-2 text-[13px]">
                <span className="w-24 shrink-0 font-mono text-[12px] text-muted-foreground tabular">{formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}</span>
                <span>{d.focus.join(" · ")}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </section>
  );
}
