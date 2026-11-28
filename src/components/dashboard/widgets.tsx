"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarClock, Check, Circle, Clock, GraduationCap, MapPin, Pin, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { Tooltip } from "@/components/ui/tooltip";
import { CourseDot } from "@/components/academic/course-dot";
import { useShell } from "@/components/shell/shell-context";
import { classesOn, creditSummary, nextClass, semesterProgress, weeklyLoad } from "@/lib/domain/academic";
import { formatDuration, WEEKDAYS, weekdayName } from "@/lib/domain/time";
import { formatCredits, formatDate, formatDateRange, SESSION_KIND_LABEL } from "@/lib/format";
import { useInstructors, useUpdatePreferences } from "@/lib/data/hooks";
import type { useWorkspace } from "@/lib/workspace/use-workspace";
import type { WidgetId } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export type Workspace = ReturnType<typeof useWorkspace>;

export const WIDGET_META: Record<WidgetId, { title: string; description: string }> = {
  today_focus: { title: "Today's focus", description: "A summary of today built from your timetable and semester." },
  getting_started: { title: "Getting started", description: "Set up your workspace step by step." },
  timetable_today: { title: "Today's timetable", description: "Classes scheduled for today." },
  next_class: { title: "Next class", description: "Your next session, its location and countdown." },
  semester_progress: { title: "Semester progress", description: "Teaching week and time remaining." },
  courses: { title: "Courses", description: "Courses in the current semester." },
  weekly_load: { title: "Weekly class load", description: "Scheduled class hours per weekday." },
  credit_summary: { title: "Credit load", description: "Credits across this semester's courses." },
};

export function WidgetFrame({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("flex h-full flex-col rounded-lg border border-border bg-surface shadow-xs", className)} aria-label={title}>
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 px-4 compact:h-9 compact:px-3">
        <h2 className="text-[12.5px] font-medium text-muted-foreground">{title}</h2>
        {action}
      </header>
      <div className="flex-1 px-4 pb-4 compact:px-3 compact:pb-3">{children}</div>
    </section>
  );
}

function NoSemester() {
  const shell = useShell();
  return (
    <EmptyState
      compact
      icon={CalendarClock}
      title="No semester yet"
      description="Create a semester to see this."
      action={
        <Button size="sm" variant="secondary" onClick={shell.openSemesterDialog}>
          New semester
        </Button>
      }
    />
  );
}

/* ------------------------------------------------------------------ */

export function TodayFocusWidget({ ws }: { ws: Workspace }) {
  const sem = ws.currentSemester;
  const today = sem ? classesOn(ws.clock.date, ws.clock.weekday, ws.semesterSchedules, ws.semesterCourses, sem) : [];
  const remaining = today.filter((c) => c.endMinutes > ws.clock.minutes);
  const progress = sem ? semesterProgress(sem, ws.clock.date) : null;
  const next = sem ? nextClass(ws.clock, ws.semesterSchedules, ws.semesterCourses, sem) : null;

  const sentences: React.ReactNode[] = [];
  if (!sem) {
    sentences.push("Start by creating your current semester, then add courses and their weekly sessions.");
  } else {
    if (progress?.status === "upcoming") sentences.push(`${sem.name} begins in ${progress.daysUntilStart} day${progress.daysUntilStart === 1 ? "" : "s"}.`);
    if (progress?.status === "ended") sentences.push(`${sem.name} has ended. Archive it or switch to your next semester.`);
    if (progress?.status === "active") {
      if (today.length === 0) sentences.push("No classes are scheduled today.");
      else if (remaining.length === 0) sentences.push(`All ${today.length} of today's classes are behind you.`);
      else {
        const list = remaining.slice(0, 3).map((c, i, arr) => (
          <React.Fragment key={c.schedule.id}>
            <span className="font-medium text-foreground">{c.course.name}</span> at <span className="font-mono tabular">{c.schedule.start_time}</span>
            {i < arr.length - 2 ? ", " : i === arr.length - 2 ? " and " : ""}
          </React.Fragment>
        ));
        sentences.push(
          <React.Fragment key="classes">
            {remaining.length === today.length ? `You have ${today.length} class${today.length === 1 ? "" : "es"} today: ` : `${remaining.length} class${remaining.length === 1 ? "" : "es"} left today: `}
            {list}
            {remaining.length > 3 ? ", and more" : ""}.
          </React.Fragment>,
        );
      }
      if (today.length === 0 && next) {
        sentences.push(
          <React.Fragment key="next">
            Next up is <span className="font-medium text-foreground">{next.course.name}</span> on {weekdayName(next.schedule.weekday)}.
          </React.Fragment>,
        );
      }
      sentences.push(`Week ${progress.week} of ${progress.totalWeeks} — ${Math.round(progress.percent)}% of the semester is behind you.`);
    }
    if (ws.semesterCourses.length === 0) sentences.push("Add your courses to see your timetable here.");
  }

  return (
    <WidgetFrame title="Today's focus" action={<span className="text-[11px] text-subtle-foreground">From your timetable</span>}>
      <p className="max-w-3xl text-[14.5px] leading-relaxed text-muted-foreground compact:text-[13.5px]">
        {sentences.map((s, i) => (
          <React.Fragment key={i}>
            {s}
            {i < sentences.length - 1 ? " " : ""}
          </React.Fragment>
        ))}
      </p>
    </WidgetFrame>
  );
}

/* ------------------------------------------------------------------ */

export function GettingStartedWidget({ ws, onHide }: { ws: Workspace; onHide: () => void }) {
  const shell = useShell();
  const instructors = useInstructors();
  const hasProfile = Boolean(ws.profile?.full_name && ws.profile?.university);
  const steps = [
    { done: ws.semesters.length > 0, label: "Create your semester", action: () => shell.openSemesterDialog() },
    { done: ws.semesterCourses.length > 0, label: "Add your courses", action: () => shell.openCourseDialog({ semesterId: ws.currentSemester?.id }) },
    { done: ws.semesterSchedules.length > 0, label: "Add weekly lectures and tutorials", href: ws.semesterCourses[0] ? `/courses/${ws.semesterCourses[0].id}?tab=schedule` : undefined },
    { done: (instructors.data?.length ?? 0) > 0, label: "Add professors and office hours", href: ws.semesterCourses[0] ? `/courses/${ws.semesterCourses[0].id}?tab=people` : undefined },
    { done: hasProfile, label: "Complete your profile", href: "/settings" },
  ];
  const done = steps.filter((s) => s.done).length;

  if (done === steps.length) {
    return (
      <WidgetFrame title="Getting started" action={<button type="button" onClick={onHide} className="text-[11px] text-subtle-foreground hover:text-foreground">Hide</button>}>
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <span className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-2.5" strokeWidth={3} />
          </span>
          Your workspace is set up. You can hide this card.
        </p>
      </WidgetFrame>
    );
  }

  return (
    <WidgetFrame
      title="Getting started"
      action={
        <button type="button" onClick={onHide} className="text-[11px] text-subtle-foreground hover:text-foreground">
          Hide
        </button>
      }
    >
      <div className="mb-3 flex items-center gap-3">
        <Progress value={(done / steps.length) * 100} className="max-w-48" />
        <span className="font-mono text-[11px] text-muted-foreground tabular">
          {done}/{steps.length}
        </span>
      </div>
      <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
        {steps.map((s) => {
          const content = (
            <>
              {s.done ? (
                <span className="flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-2.5" strokeWidth={3} />
                </span>
              ) : (
                <Circle className="size-4 text-border-strong" />
              )}
              <span className={cn("truncate", s.done && "text-subtle-foreground line-through decoration-border-strong")}>{s.label}</span>
            </>
          );
          const cls = "flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-left text-[13px] transition-colors hover:bg-surface-2 disabled:hover:bg-transparent";
          return (
            <li key={s.label}>
              {s.done ? (
                <div className={cls}>{content}</div>
              ) : s.href ? (
                <Link href={s.href} className={cls}>
                  {content}
                </Link>
              ) : (
                <button type="button" className={cls} onClick={s.action} disabled={!s.action}>
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </WidgetFrame>
  );
}

/* ------------------------------------------------------------------ */

export function TimetableTodayWidget({ ws }: { ws: Workspace }) {
  const sem = ws.currentSemester;
  if (!sem) return <WidgetFrame title="Today's timetable"><NoSemester /></WidgetFrame>;
  const classes = classesOn(ws.clock.date, ws.clock.weekday, ws.semesterSchedules, ws.semesterCourses, sem);
  return (
    <WidgetFrame title="Today's timetable" action={<span className="text-[11px] text-subtle-foreground">{formatDate(ws.clock.date, { weekday: "long", day: "numeric", month: "short" })}</span>}>
      {classes.length === 0 ? (
        <EmptyState compact icon={Clock} title="Nothing scheduled today" description={ws.semesterSchedules.length === 0 ? "Add sessions to a course to build your timetable." : "Enjoy the free time."} />
      ) : (
        <ol className="grid gap-0.5">
          {classes.map((c) => {
            const status = ws.clock.minutes >= c.endMinutes ? "done" : ws.clock.minutes >= c.startMinutes ? "now" : "upcoming";
            return (
              <li key={c.schedule.id}>
                <Link
                  href={`/courses/${c.course.id}`}
                  className={cn("flex items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-surface-2 compact:py-1.5", status === "now" && "bg-primary-soft hover:bg-primary-soft")}
                >
                  <span className="w-11 shrink-0 font-mono text-[12px] text-muted-foreground tabular">{c.schedule.start_time}</span>
                  <CourseDot color={c.course.color} className="h-7 w-[3px] rounded-full" />
                  <div className={cn("min-w-0 flex-1", status === "done" && "opacity-55")}>
                    <p className="truncate text-[13px] font-medium">{c.course.name}</p>
                    <p className="truncate text-[11.5px] text-muted-foreground">
                      {SESSION_KIND_LABEL[c.schedule.kind]}
                      {c.schedule.location ? ` · ${c.schedule.location}` : ""} · until {c.schedule.end_time}
                    </p>
                  </div>
                  {status === "now" ? <span className="text-[11px] font-medium text-primary">Now</span> : status === "done" ? <span className="text-[11px] text-subtle-foreground">Done</span> : null}
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </WidgetFrame>
  );
}

/* ------------------------------------------------------------------ */

export function NextClassWidget({ ws }: { ws: Workspace }) {
  const sem = ws.currentSemester;
  if (!sem) return <WidgetFrame title="Next class"><NoSemester /></WidgetFrame>;
  const next = nextClass(ws.clock, ws.semesterSchedules, ws.semesterCourses, sem);
  return (
    <WidgetFrame title="Next class">
      {!next ? (
        <EmptyState compact icon={CalendarClock} title="No upcoming classes this week" description="Sessions you add to your courses appear here." />
      ) : (
        <Link href={`/courses/${next.course.id}`} className="group grid gap-4 rounded-md">
          <div className="flex items-start gap-3">
            <CourseDot color={next.course.color} className="mt-1.5 size-2.5" />
            <div className="min-w-0">
              <p className="truncate text-[15px] font-medium tracking-[-0.01em] group-hover:underline">{next.course.name}</p>
              <p className="text-[12.5px] text-muted-foreground">
                {SESSION_KIND_LABEL[next.schedule.kind]} · {next.minutesUntilStart >= 1440 || next.date !== ws.clock.date ? `${weekdayName(next.schedule.weekday)} ` : ""}
                <span className="font-mono tabular">
                  {next.schedule.start_time}–{next.schedule.end_time}
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] text-subtle-foreground">{next.inProgress ? "In progress" : "Starts in"}</p>
              <p className="font-mono text-[26px] leading-tight font-medium tracking-tight tabular compact:text-[22px]">
                {next.inProgress ? `${formatDuration(next.endMinutes - ws.clock.minutes)} left` : formatDuration(next.minutesUntilStart)}
              </p>
            </div>
            {next.schedule.location || next.course.room ? (
              <p className="flex max-w-[55%] items-center gap-1 truncate text-[12px] text-muted-foreground">
                <MapPin className="size-3.5 shrink-0" />
                <span className="truncate">{next.schedule.location ?? next.course.room}</span>
              </p>
            ) : null}
          </div>
        </Link>
      )}
    </WidgetFrame>
  );
}

/* ------------------------------------------------------------------ */

export function SemesterProgressWidget({ ws }: { ws: Workspace }) {
  const sem = ws.currentSemester;
  if (!sem) return <WidgetFrame title="Semester progress"><NoSemester /></WidgetFrame>;
  const p = semesterProgress(sem, ws.clock.date);
  return (
    <WidgetFrame title="Semester progress" action={<Link href="/semesters" className="text-[11px] text-subtle-foreground hover:text-foreground">Manage</Link>}>
      <div className="grid gap-4">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[15px] font-medium">{sem.name}</p>
            <p className="text-[12px] text-muted-foreground">{formatDateRange(sem.start_date, sem.end_date)}</p>
          </div>
          <p className="font-mono text-[26px] leading-none font-medium tracking-tight tabular compact:text-[22px]">{Math.round(p.percent)}%</p>
        </div>
        <Progress value={p.percent} aria-label="Semester elapsed" />
        <dl className="grid grid-cols-3 gap-2 text-[12px]">
          <div>
            <dt className="text-subtle-foreground">Week</dt>
            <dd className="font-mono tabular">{p.week ? `${p.week} / ${p.totalWeeks}` : `– / ${p.totalWeeks}`}</dd>
          </div>
          <div>
            <dt className="text-subtle-foreground">{p.status === "upcoming" ? "Starts in" : "Remaining"}</dt>
            <dd className="font-mono tabular">{p.status === "upcoming" ? `${p.daysUntilStart} d` : `${p.daysRemaining} d`}</dd>
          </div>
          <div>
            <dt className="text-subtle-foreground">Status</dt>
            <dd className="capitalize">{p.status}</dd>
          </div>
        </dl>
      </div>
    </WidgetFrame>
  );
}

/* ------------------------------------------------------------------ */

export function CoursesWidget({ ws }: { ws: Workspace }) {
  const shell = useShell();
  const updatePrefs = useUpdatePreferences();
  const pinned = ws.preferences?.pinned_course_ids ?? [];
  if (!ws.currentSemester) return <WidgetFrame title="Courses"><NoSemester /></WidgetFrame>;
  const courses = [...ws.semesterCourses].sort((a, b) => Number(pinned.includes(b.id)) - Number(pinned.includes(a.id)));
  const sessionsPerWeek = (id: string) => ws.semesterSchedules.filter((s) => s.course_id === id).length;

  const togglePin = (id: string) =>
    updatePrefs.mutate({ pinned_course_ids: pinned.includes(id) ? pinned.filter((p) => p !== id) : [...pinned, id].slice(-20) });

  return (
    <WidgetFrame
      title="Courses"
      action={
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-xs" aria-label="Add course" onClick={() => shell.openCourseDialog({ semesterId: ws.currentSemester?.id })}>
            <Plus />
          </Button>
          <Link href="/courses" className="text-[11px] text-subtle-foreground hover:text-foreground">
            View all
          </Link>
        </div>
      }
    >
      {courses.length === 0 ? (
        <EmptyState
          compact
          icon={GraduationCap}
          title="No courses in this semester"
          action={
            <Button size="sm" variant="secondary" onClick={() => shell.openCourseDialog({ semesterId: ws.currentSemester?.id })}>
              Add a course
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((c) => {
            const isPinned = pinned.includes(c.id);
            const n = sessionsPerWeek(c.id);
            return (
              <li key={c.id} className="group relative">
                <Link
                  href={`/courses/${c.id}`}
                  className="flex h-full flex-col gap-3 rounded-md border border-border p-3 transition-[border-color,background-color] duration-150 hover:border-border-strong hover:bg-surface-hover compact:gap-2 compact:p-2.5"
                >
                  <div className="flex items-start gap-2 pr-6">
                    <CourseDot color={c.color} className="mt-[5px]" />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium">{c.name}</p>
                      {c.code ? <p className="font-mono text-[11px] text-subtle-foreground">{c.code}</p> : null}
                    </div>
                  </div>
                  <div className="mt-auto flex items-center gap-3 text-[11.5px] text-muted-foreground">
                    {formatCredits(c.credits, c.credit_unit) ? <span className="font-mono tabular">{formatCredits(c.credits, c.credit_unit)}</span> : null}
                    <span>
                      {n} session{n === 1 ? "" : "s"}/week
                    </span>
                  </div>
                </Link>
                <Tooltip content={isPinned ? "Unpin from sidebar" : "Pin to sidebar"}>
                  <button
                    type="button"
                    onClick={() => togglePin(c.id)}
                    aria-pressed={isPinned}
                    aria-label={isPinned ? `Unpin ${c.name}` : `Pin ${c.name}`}
                    className={cn(
                      "absolute top-2 right-2 rounded-sm p-1 text-subtle-foreground transition-opacity hover:bg-surface-2 hover:text-foreground focus-visible:opacity-100",
                      isPinned ? "opacity-100" : "opacity-0 group-hover:opacity-100 max-md:opacity-100",
                    )}
                  >
                    <Pin className={cn("size-3.5", isPinned && "fill-current")} />
                  </button>
                </Tooltip>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetFrame>
  );
}

/* ------------------------------------------------------------------ */

export function WeeklyLoadWidget({ ws }: { ws: Workspace }) {
  if (!ws.currentSemester) return <WidgetFrame title="Weekly class load"><NoSemester /></WidgetFrame>;
  const load = weeklyLoad(ws.semesterSchedules, ws.semesterCourses);
  const total = load.reduce((a, b) => a + b, 0);
  const max = Math.max(60, ...load);
  return (
    <WidgetFrame title="Weekly class load" action={<span className="font-mono text-[11px] text-subtle-foreground tabular">{formatDuration(total)} / week</span>}>
      {total === 0 ? (
        <EmptyState compact icon={Clock} title="No sessions yet" description="Lectures, tutorials and labs you add are counted here." />
      ) : (
        <div className="grid h-full grid-cols-7 items-end gap-2 pt-2" role="img" aria-label={`Class hours per weekday: ${WEEKDAYS.map((d, i) => `${d.long} ${formatDuration(load[i] ?? 0)}`).join(", ")}`}>
          {WEEKDAYS.map((d, i) => {
            const minutes = load[i] ?? 0;
            const isToday = d.value === ws.clock.weekday;
            return (
              <div key={d.value} className="flex flex-col items-center gap-1.5">
                <span className="font-mono text-[10px] text-subtle-foreground tabular">{minutes ? formatDuration(minutes) : ""}</span>
                <div className="flex h-24 w-full items-end compact:h-20">
                  <div
                    className={cn("w-full rounded-[3px] transition-[height] duration-500 ease-out", isToday ? "bg-primary" : "bg-secondary-accent/45")}
                    style={{ height: `${Math.max(minutes ? 6 : 2, (minutes / max) * 100)}%` }}
                  />
                </div>
                <span className={cn("text-[11px]", isToday ? "font-medium text-foreground" : "text-subtle-foreground")}>{d.short}</span>
              </div>
            );
          })}
        </div>
      )}
    </WidgetFrame>
  );
}

/* ------------------------------------------------------------------ */

export function CreditSummaryWidget({ ws }: { ws: Workspace }) {
  if (!ws.currentSemester) return <WidgetFrame title="Credit load"><NoSemester /></WidgetFrame>;
  const s = creditSummary(ws.semesterCourses);
  const primary = s.ects > 0 || s.credits === 0 ? { value: s.ects, unit: "ECTS" } : { value: s.credits, unit: "credits" };
  return (
    <WidgetFrame title="Credit load" action={<Link href="/courses" className="inline-flex items-center gap-0.5 text-[11px] text-subtle-foreground hover:text-foreground">Courses <ArrowUpRight className="size-3" /></Link>}>
      <div className="grid gap-3">
        <p className="font-mono text-[30px] leading-none font-medium tracking-tight tabular compact:text-[24px]">
          {primary.value}
          <span className="ml-1.5 font-sans text-[13px] font-normal text-muted-foreground">{primary.unit}</span>
        </p>
        <p className="text-[12.5px] text-muted-foreground">
          Across {s.courseCount} course{s.courseCount === 1 ? "" : "s"}
          {s.ects > 0 && s.credits > 0 ? `, plus ${s.credits} credits` : ""}
          {s.unweightedCount > 0 ? ` · ${s.unweightedCount} without credits set` : ""}.
        </p>
        <p className="text-[11.5px] text-subtle-foreground">For reference, a full-time ECTS semester is typically 30 credits.</p>
      </div>
    </WidgetFrame>
  );
}
