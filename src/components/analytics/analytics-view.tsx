"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3 } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useEntities } from "@/lib/data/hooks";
import { localDate, minutesByCourse, minutesPerDay, minutesPerWeek, streak } from "@/lib/domain/productivity";
import { isDone } from "@/lib/domain/tasks";
import { addDays, formatDuration } from "@/lib/domain/time";
import { formatDate } from "@/lib/format";
import { useGradeBook } from "@/lib/workspace/use-grade-book";
import { useWorkspace } from "@/lib/workspace/use-workspace";

/* Single-series charts use the accent token; grid and axes stay recessive. */
const MARK = "var(--primary)";
const GRID = "var(--border)";
const AXIS = "var(--muted-foreground)";

export function AnalyticsView() {
  const ws = useWorkspace();
  const book = useGradeBook();
  const focus = useEntities("focus_sessions");
  const tasks = useEntities("tasks");
  const reviews = useEntities("flashcard_reviews");
  const attempts = useEntities("test_attempts");
  const sets = useEntities("practice_sets");
  const [range, setRange] = React.useState<"14" | "30" | "90">("30");
  const days = Number(range);
  const today = ws.clock.date;
  const from = addDays(today, -days + 1);
  const loading = focus.isPending || tasks.isPending || reviews.isPending || attempts.isPending || book.isLoading;

  const perDay = minutesPerDay(focus.data ?? [], today, days);
  const weeks = minutesPerWeek(focus.data ?? [], today, 8);
  const inRange = (focus.data ?? []).filter((f) => localDate(f.started_at) >= from);
  const byCourse = [...minutesByCourse(inRange).entries()]
    .map(([id, minutes]) => ({ name: ws.courses.find((c) => c.id === id)?.name ?? "No course", minutes: Math.round(minutes) }))
    .sort((a, b) => b.minutes - a.minutes);
  const totalMinutes = perDay.reduce((s, d) => s + d.minutes, 0);
  const thisWeek = weeks[weeks.length - 1]?.minutes ?? 0;

  const grades = book.summaries
    .filter((s) => s.course.semester_id === ws.currentSemester?.id && s.display_percent != null)
    .map((s) => ({ name: s.course.code ?? s.course.name, percent: Math.round(s.display_percent! * 10) / 10, pass: s.scheme?.pass_percent ?? null }));

  const reviewsInRange = (reviews.data ?? []).filter((r) => localDate(r.reviewed_at) >= from);
  const recalled = reviewsInRange.filter((r) => r.state_before === "review" && r.rating > 1).length;
  const reviewedMature = reviewsInRange.filter((r) => r.state_before === "review").length;
  const reviewsPerDay = Array.from({ length: days }, (_, i) => {
    const date = addDays(from, i);
    return { date, reviews: reviewsInRange.filter((r) => localDate(r.reviewed_at) === date).length };
  });

  const doneTasks = (tasks.data ?? []).filter((t) => isDone(t) && t.completed_at && localDate(t.completed_at) >= from).length;
  const dueInRange = (tasks.data ?? []).filter((t) => t.due_date && t.due_date >= from && t.due_date <= today);
  const onTime = dueInRange.filter((t) => isDone(t) && t.completed_at && localDate(t.completed_at) <= t.due_date!).length;

  const practice = (attempts.data ?? [])
    .filter((a) => a.finished_at && a.max_points)
    .sort((a, b) => a.finished_at!.localeCompare(b.finished_at!))
    .map((a) => ({ date: localDate(a.finished_at!), score: Math.round(((a.score_points ?? 0) / a.max_points!) * 100), set: sets.data?.find((s) => s.id === a.set_id)?.title ?? "Practice" }));

  const tick = (d: string) => formatDate(d, { day: "numeric", month: "short" });

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Analytics"
        description="Your study time, results and habits, calculated from what you record in Academia."
        actions={
          <Select value={range} onValueChange={(v) => setRange(v as typeof range)}>
            <SelectTrigger className="w-40" aria-label="Time range">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="14">Last 14 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
            </SelectContent>
          </Select>
        }
      />
      {loading ? (
        <Skeleton className="h-96" />
      ) : (
        <>
          <section className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="Key figures">
            <Tile label={`Study time, last ${days} days`} value={formatDuration(totalMinutes)} />
            <Tile label="This week" value={formatDuration(thisWeek)} />
            <Tile label="Streak (≥15 min/day)" value={`${streak(perDay, 15)} d`} />
            <Tile label="Tasks done on time" value={dueInRange.length ? `${onTime}/${dueInRange.length}` : "—"} hint={`${doneTasks} completed in range`} />
            <Tile label="Flashcard recall" value={reviewedMature ? `${Math.round((recalled / reviewedMature) * 100)}%` : "—"} hint={`${reviewsInRange.length} reviews`} />
          </section>

          {totalMinutes === 0 && !reviewsInRange.length && !practice.length && !grades.length ? (
            <EmptyState icon={BarChart3} title="Not much to show yet" description="Use the Focus Room, review flashcards, take practice sets and enter grades — charts appear as data comes in." />
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Study time per day" subtitle="Minutes in the Focus Room" table={perDay.filter((d) => d.minutes).map((d) => [tick(d.date), `${d.minutes} min`])} headers={["Day", "Minutes"]}>
              <BarChart accessibilityLayer={false} data={perDay} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={2}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="date" tickFormatter={tick} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={24} />
                <YAxis tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip cursor={{ fill: "var(--surface-hover)" }} content={<Tip format={(p) => [tick(String(p.date)), `${p.minutes} min`]} />} />
                <Bar dataKey="minutes" fill={MARK} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
              </BarChart>
            </ChartCard>

            <ChartCard title="Study time by course" subtitle={`Last ${days} days`} table={byCourse.map((c) => [c.name, `${c.minutes} min`])} headers={["Course", "Minutes"]}>
              <BarChart accessibilityLayer={false} data={byCourse} layout="vertical" margin={{ top: 4, right: 16, bottom: 0, left: 8 }} barCategoryGap={6}>
                <CartesianGrid horizontal={false} stroke={GRID} />
                <XAxis type="number" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                <YAxis type="category" dataKey="name" width={130} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} />
                <Tooltip cursor={{ fill: "var(--surface-hover)" }} content={<Tip format={(p) => [String(p.name), `${p.minutes} min`]} />} />
                <Bar dataKey="minutes" fill={MARK} radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false} />
              </BarChart>
            </ChartCard>

            <ChartCard title="Current course results" subtitle="Average of graded work; dashed line is each course's pass mark" table={grades.map((g) => [g.name, `${g.percent}%`, g.pass != null ? `${g.pass}%` : "—"])} headers={["Course", "Result", "Pass mark"]}>
              <BarChart accessibilityLayer={false} data={grades} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={8}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="name" tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} />
                <YAxis domain={[0, 100]} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: "var(--surface-hover)" }} content={<Tip format={(p) => [String(p.name), `${p.percent}%${p.pass != null ? ` · pass ${p.pass}%` : ""}`]} />} />
                {[...new Set(grades.map((g) => g.pass).filter((p): p is number => p != null))].map((p) => (
                  <ReferenceLine key={p} y={p} stroke={AXIS} strokeDasharray="4 4" />
                ))}
                <Bar dataKey="percent" fill={MARK} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
              </BarChart>
            </ChartCard>

            <ChartCard title="Flashcard reviews per day" subtitle={`${reviewsInRange.length} in the last ${days} days`} table={reviewsPerDay.filter((d) => d.reviews).map((d) => [tick(d.date), String(d.reviews)])} headers={["Day", "Reviews"]}>
              <BarChart accessibilityLayer={false} data={reviewsPerDay} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={2}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="date" tickFormatter={tick} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} interval="preserveStartEnd" minTickGap={24} />
                <YAxis tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip cursor={{ fill: "var(--surface-hover)" }} content={<Tip format={(p) => [tick(String(p.date)), `${p.reviews} reviews`]} />} />
                <Bar dataKey="reviews" fill={MARK} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
              </BarChart>
            </ChartCard>

            <ChartCard title="Practice scores" subtitle="Each finished practice set or mock exam" table={practice.map((p) => [tick(p.date), p.set, `${p.score}%`])} headers={["Day", "Set", "Score"]} className="lg:col-span-2">
              <LineChart accessibilityLayer={false} data={practice} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="date" tickFormatter={tick} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={{ stroke: GRID }} minTickGap={24} />
                <YAxis domain={[0, 100]} tick={{ fill: AXIS, fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ stroke: AXIS, strokeDasharray: "3 3" }} content={<Tip format={(p) => [`${tick(String(p.date))} · ${p.set}`, `${p.score}%`]} />} />
                <Line dataKey="score" stroke={MARK} strokeWidth={2} dot={{ r: 4, fill: MARK, stroke: "var(--surface)", strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive={false} />
              </LineChart>
            </ChartCard>
          </div>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-4 py-3">
      <p className="text-[11.5px] text-muted-foreground">{label}</p>
      <p className="font-mono text-[20px] font-medium tabular">{value}</p>
      {hint ? <p className="text-[11px] text-subtle-foreground">{hint}</p> : null}
    </div>
  );
}

function ChartCard({ title, subtitle, children, table, headers, className }: { title: string; subtitle: string; children: React.ReactElement; table: string[][]; headers: string[]; className?: string }) {
  const id = React.useId();
  return (
    <section aria-labelledby={id} className={`grid gap-2 rounded-lg border border-border bg-surface p-4 ${className ?? ""}`}>
      <div>
        <h2 id={id} className="text-[13.5px] font-medium">
          {title}
        </h2>
        <p className="text-[12px] text-muted-foreground">{subtitle}</p>
      </div>
      {table.length ? (
        <>
          <div className="h-56" aria-hidden>
            <ResponsiveContainer width="100%" height="100%">
              {children}
            </ResponsiveContainer>
          </div>
          <details className="text-[12px]">
            <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
            <table className="mt-2 w-full">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr className="text-left text-muted-foreground">
                  {headers.map((h) => (
                    <th key={h} scope="col" className="py-1 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.map((r, i) => (
                  <tr key={i} className="border-t border-border">
                    {r.map((c, j) => (
                      <td key={j} className={j ? "py-1 font-mono tabular" : "py-1"}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      ) : (
        <p className="py-10 text-center text-[12.5px] text-muted-foreground">No data in this range yet.</p>
      )}
    </section>
  );
}

function Tip({ active, payload, format }: { active?: boolean; payload?: { payload: Record<string, unknown> }[]; format: (p: Record<string, unknown>) => [string, string] }) {
  if (!active || !payload?.length) return null;
  const [label, value] = format(payload[0]!.payload);
  return (
    <div className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-[12px] shadow-md">
      <p className="text-muted-foreground">{label}</p>
      <p className="font-mono font-medium text-foreground tabular">{value}</p>
    </div>
  );
}
