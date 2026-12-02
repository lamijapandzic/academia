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
import { ASSESSMENT_KIND_LABEL, formatCredits, formatDate, formatDateRange, formatNumber, formatPercent, SESSION_KIND_LABEL } from "@/lib/format";
import { useEntities, useInstructors, useUpdatePreferences } from "@/lib/data/hooks";
import { upcomingDeadlines, upcomingExams } from "@/lib/domain/upcoming";
import { computeCourseGrade, requiredForTarget } from "@/lib/domain/grades";
import { useGradeBook } from "@/lib/workspace/use-grade-book";
import { HonorsLine } from "@/components/progress/academic-progress";
import { useAcademicRecord } from "@/lib/universities/use-academic-record";
import { assumptionsInUse } from "@/lib/universities/academic-record";
import { briefingLines, type Advice, type BriefingFacts } from "@/lib/domain/briefing";
import { useStudyContext } from "@/lib/workspace/use-study-context";
import { useAiReady } from "@/components/ai/tutor-chat";
import { adviceWithAi } from "@/lib/ai/client";
import { useRepository } from "@/lib/data/provider";
import { minutesPerDay } from "@/lib/domain/productivity";
import { buildQueue } from "@/lib/domain/fsrs";
import { useAttendanceData } from "@/components/attendance/attendance";
import { useTaskActions } from "@/components/tasks/use-task-actions";
import { Checkbox } from "@/components/ui/checkbox";
import type { useWorkspace } from "@/lib/workspace/use-workspace";
import type { WidgetId } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/use-i18n";
import type { MessageKey } from "@/lib/i18n/messages";


export type Workspace = ReturnType<typeof useWorkspace>;

export const WIDGET_META: Record<WidgetId, { title: string; description: string }> = {
  today_focus: { title: "Today's focus", description: "A summary of today built from your timetable, deadlines, exams and grades." },
  getting_started: { title: "Getting started", description: "Set up your workspace step by step." },
  timetable_today: { title: "Today's timetable", description: "Classes scheduled for today." },
  next_class: { title: "Next class", description: "Your next session, its location and countdown." },
  semester_progress: { title: "Semester progress", description: "Teaching week and time remaining." },
  courses: { title: "Courses", description: "Courses in the current semester." },
  weekly_load: { title: "Weekly class load", description: "Scheduled class hours per weekday." },
  credit_summary: { title: "Credit load", description: "Credits across this semester's courses." },
  upcoming_deadlines: { title: "Deadlines", description: "Overdue and upcoming tasks and assignments." },
  upcoming_exams: { title: "Upcoming exams", description: "Exams with countdowns and the score you need." },
  grades_overview: { title: "Grades", description: "Current results and semester GPA." },
  daily_briefing: { title: "Daily briefing", description: "Today's classes, deadlines, exams, plan and reviews in a few lines, optionally written up by AI." },
  academic_standing: { title: "Academic standing", description: "GPA, CGPA, earned credits, standing and honours under your university's rules." },
};
const WIDGET_BY_TITLE = new Map(Object.entries(WIDGET_META).map(([id, m]) => [m.title, id]));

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
  const t = useT();
  const widgetId = WIDGET_BY_TITLE.get(title);
  const label = widgetId ? t(`widget.${widgetId}` as MessageKey) : title;
  return (
    <section className={cn("flex h-full flex-col rounded-lg border border-border bg-surface shadow-xs", className)} aria-label={label}>
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 px-4 compact:h-9 compact:px-3">
        <h2 className="text-[12.5px] font-medium text-muted-foreground">{label}</h2>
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
  const tasksQ = useEntities("tasks");
  const assessmentsQ = useEntities("assessments");
  const book = useGradeBook();
  const attendance = useAttendanceData();
  const exams = upcomingExams(assessmentsQ.data ?? [], ws.courses, ws.clock.date, sem?.id ?? null, 14);
  const deadlines = upcomingDeadlines(tasksQ.data ?? [], assessmentsQ.data ?? [], ws.courses, ws.clock.date, ws.clock.minutes, sem?.id ?? null, 1);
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
      const exam = exams[0];
      if (exam) {
        const req = exam.course.target_grade != null ? requiredForTarget(book.summaryFor(exam.course.id)?.grade ?? computeCourseGrade({ mode: "weighted" }, [], []), exam.course.target_grade) : null;
        sentences.push(
          <React.Fragment key="exam">
            Your <span className="font-medium text-foreground">{exam.course.name}</span> {exam.assessment.name.toLowerCase().includes(ASSESSMENT_KIND_LABEL[exam.assessment.kind].toLowerCase()) ? exam.assessment.name : `${exam.assessment.name} (${ASSESSMENT_KIND_LABEL[exam.assessment.kind].toLowerCase()})`} is{" "}
            {exam.days === 0 ? "today" : exam.days === 1 ? "tomorrow" : `in ${exam.days} days`}
            {req?.status === "achievable" ? (
              <>
                {" "}— averaging <span className="font-mono text-foreground tabular">{formatPercent(req.required_percent)}</span> on the remaining work would reach your {exam.course.target_grade}% target
              </>
            ) : null}
            .
          </React.Fragment>,
        );
      }
      const overdue = deadlines.filter((d) => d.overdue);
      const soon = deadlines.filter((d) => !d.overdue);
      if (soon.length) {
        const d0 = soon[0]!;
        sentences.push(
          <React.Fragment key="due">
            <span className="font-medium text-foreground">{d0.title}</span>
            {d0.course ? ` for ${d0.course.name}` : ""} is due {d0.days === 0 ? "today" : "tomorrow"}
            {d0.due_time ? ` at ${d0.due_time}` : ""}
            {soon.length > 1 ? `, along with ${soon.length - 1} more` : ""}.
          </React.Fragment>,
        );
      }
      if (overdue.length) sentences.push(`${overdue.length} task${overdue.length === 1 ? " is" : "s are"} overdue.`);
      const atLimit = attendance.data.filter((d) => d.stats.status === "warning" || d.stats.status === "exceeded");
      if (atLimit.length) sentences.push(`Attendance in ${atLimit.map((d) => d.course.name).join(" and ")} is close to the limit.`);
      sentences.push(`Week ${progress.week} of ${progress.totalWeeks} — ${Math.round(progress.percent)}% of the semester is behind you.`);
    }
    if (ws.semesterCourses.length === 0) sentences.push("Add your courses to see your timetable here.");
  }

  return (
    <WidgetFrame title="Today's focus" action={<span className="text-[11px] text-subtle-foreground">Built from your own data</span>}>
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
                  {/* Finished classes are de-emphasised with colour, not opacity, to keep 4.5:1 contrast. */}
                  <div className="min-w-0 flex-1">
                    <p className={cn("truncate text-[13px] font-medium", status === "done" && "text-muted-foreground line-through decoration-border-strong")}>{c.course.name}</p>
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

/* ------------------------------------------------------------------ */

export function UpcomingDeadlinesWidget({ ws }: { ws: Workspace }) {
  const tasks = useEntities("tasks");
  const assessments = useEntities("assessments");
  const actions = useTaskActions();
  const list = upcomingDeadlines(tasks.data ?? [], assessments.data ?? [], ws.courses, ws.clock.date, ws.clock.minutes, ws.currentSemester?.id ?? null, 14).slice(0, 6);
  return (
    <WidgetFrame title="Deadlines" action={<Link href="/tasks" className="text-[11px] text-subtle-foreground hover:text-foreground">All tasks</Link>}>
      {list.length === 0 ? (
        <EmptyState compact icon={Check} title="Nothing due in the next two weeks" description="Tasks and assignments with due dates show up here." />
      ) : (
        <ul className="grid gap-0.5">
          {list.map((d) => (
            <li key={`${d.source}:${d.id}`} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-surface-2">
              {d.task ? (
                <Checkbox className="size-4 rounded-full" checked={false} onCheckedChange={() => void actions.toggleDone(d.task!)} aria-label={`Mark "${d.title}" as done`} />
              ) : (
                <Circle className="size-4 text-border-strong" aria-hidden />
              )}
              <Link href={d.task ? `/tasks?task=${d.id}` : `/courses/${d.course?.id}?tab=grades`} className="min-w-0 flex-1">
                <p className="truncate text-[13px]">{d.title}</p>
                {d.course ? (
                  <p className="flex items-center gap-1.5 truncate text-[11.5px] text-muted-foreground">
                    <CourseDot color={d.course.color} /> {d.course.name}
                  </p>
                ) : null}
              </Link>
              <span className={cn("shrink-0 text-[11.5px] tabular", d.overdue ? "font-medium text-danger" : d.days <= 1 ? "text-warning" : "text-muted-foreground")}>
                {d.overdue ? "Overdue" : d.days === 0 ? `Today${d.due_time ? ` ${d.due_time}` : ""}` : d.days === 1 ? "Tomorrow" : `${d.days} days`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </WidgetFrame>
  );
}

export function UpcomingExamsWidget({ ws }: { ws: Workspace }) {
  const assessments = useEntities("assessments");
  const book = useGradeBook();
  const exams = upcomingExams(assessments.data ?? [], ws.courses, ws.clock.date, ws.currentSemester?.id ?? null).slice(0, 4);
  return (
    <WidgetFrame title="Upcoming exams">
      {exams.length === 0 ? (
        <EmptyState compact icon={CalendarClock} title="No exams scheduled" description="Add exams with dates in a course's Grades tab." />
      ) : (
        <ul className="grid gap-3">
          {exams.map((e) => {
            const summary = book.summaryFor(e.course.id);
            const target = e.course.target_grade;
            const req = summary && target != null ? requiredForTarget(summary.grade, target) : null;
            return (
              <li key={e.assessment.id}>
                <Link href={`/courses/${e.course.id}?tab=grades`} className="flex items-start gap-3 rounded-md">
                  <div className="flex w-12 shrink-0 flex-col items-center rounded-md border border-border py-1">
                    <span className="font-mono text-[17px] leading-tight font-medium tabular">{e.days}</span>
                    <span className="text-[10px] text-muted-foreground">{e.days === 1 ? "day" : "days"}</span>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">{e.assessment.name}</p>
                    <p className="flex items-center gap-1.5 truncate text-[11.5px] text-muted-foreground">
                      <CourseDot color={e.course.color} /> {e.course.name} · {formatDate(e.assessment.due_date!, { weekday: "short", day: "numeric", month: "short" })}
                      {e.assessment.due_time ? ` ${e.assessment.due_time}` : ""}
                    </p>
                    {req?.status === "achievable" ? (
                      <p className="text-[11.5px] text-muted-foreground">
                        Need <span className="font-mono text-foreground tabular">{formatPercent(req.required_percent)}</span> average on remaining work for {target}%
                      </p>
                    ) : req?.status === "unreachable" ? (
                      <p className="text-[11.5px] text-warning">{target}% is no longer reachable</p>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetFrame>
  );
}

export function GradesOverviewWidget({ ws }: { ws: Workspace }) {
  const book = useGradeBook();
  const sem = ws.currentSemester;
  const rows = book.summaries.filter((s) => s.course.semester_id === sem?.id && !s.course.is_archived && s.scheme);
  const gpa = sem ? book.bySemester.find((x) => x.semester.id === sem.id) : null;
  return (
    <WidgetFrame title="Grades" action={<Link href="/grades" className="text-[11px] text-subtle-foreground hover:text-foreground">All grades</Link>}>
      {rows.length === 0 ? (
        <EmptyState compact icon={GraduationCap} title="No grading set up yet" description="Open a course's Grades tab to add its assessments." />
      ) : (
        <div className="grid gap-3">
          {gpa?.gpa.gpa != null ? (
            <p className="text-[12px] text-muted-foreground">
              Semester GPA <span className="font-mono text-[15px] font-medium text-foreground tabular">{formatNumber(gpa.gpa.gpa)}</span>
              {gpa.provisional ? " · provisional" : ""}
            </p>
          ) : null}
          <ul className="grid gap-1.5">
            {rows.map((r) => (
              <li key={r.course.id}>
                <Link href={`/courses/${r.course.id}?tab=grades`} className="flex items-center gap-2.5 text-[13px] hover:underline">
                  <CourseDot color={r.course.color} />
                  <span className="min-w-0 flex-1 truncate">{r.course.name}</span>
                  <span className={cn("font-mono tabular", r.passing === false && "text-danger")}>{formatPercent(r.display_percent)}</span>
                  <span className="w-7 text-right text-[12px] text-muted-foreground">{r.band?.label ?? ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </WidgetFrame>
  );
}

export function AcademicStandingWidget({ ws }: { ws: Workspace }) {
  const record = useAcademicRecord();
  const r = record.current;
  const action = (
    <Link href="/progress" className="text-[11px] text-subtle-foreground hover:text-foreground">
      Progress
    </Link>
  );
  if (!record.rules || !r) {
    return (
      <WidgetFrame title="Academic standing" action={action}>
        <EmptyState
          compact
          icon={GraduationCap}
          title="No university rules selected"
          description="Choose your university in Settings → Academic to see CGPA, standing and honours under its rules."
        />
      </WidgetFrame>
    );
  }
  const term = r.terms.find((t) => t.semester.id === ws.currentSemester?.id);
  const assumed = assumptionsInUse(record.attempts, record.rules);
  const fmt = (v: number | null | undefined) => (v == null ? "—" : v.toFixed(2));
  return (
    <WidgetFrame title={`${record.rules.shortName} standing`} action={action}>
      <div className="grid gap-3">
        <dl className="grid grid-cols-2 gap-3">
          <div>
            <dt className="text-[11.5px] text-muted-foreground">Semester GPA</dt>
            <dd className="font-mono text-[17px] font-medium tabular">{fmt(term?.term.gpa)}</dd>
          </div>
          <div>
            <dt className="text-[11.5px] text-muted-foreground">CGPA</dt>
            <dd className="font-mono text-[17px] font-medium tabular">{fmt(r.cumulative.gpa)}</dd>
          </div>
          <div>
            <dt className="text-[11.5px] text-muted-foreground">Earned / registered</dt>
            <dd className="font-mono text-[13px] tabular">
              {formatNumber(r.officialCumulative.earnedCredits)} / {formatNumber(r.cumulative.registeredCredits)} {record.rules.creditUnit}
            </dd>
          </div>
          <div>
            <dt className="text-[11.5px] text-muted-foreground">Standing</dt>
            <dd className="text-[13px]">{r.standing.current.label}</dd>
          </div>
        </dl>
        {term ? <HonorsLine honors={term.honors} compact /> : null}
        {r.cumulative.provisional ? <p className="text-[11.5px] text-muted-foreground">Includes projected grades for courses in progress.</p> : null}
        {assumed.length ? <p className="text-[11.5px] text-warning">Includes an assumption not confirmed by {record.rules.shortName}: {assumed.map((a) => a.title).join("; ")}.</p> : null}
      </div>
    </WidgetFrame>
  );
}

export function DailyBriefingWidget({ ws }: { ws: Workspace }) {
  const ctx = useStudyContext();
  const tasks = useEntities("tasks");
  const cards = useEntities("flashcards");
  const aiReady = useAiReady();
  const repo = useRepository();
  const [ai, setAi] = React.useState<Advice | "loading" | null>(null);
  if (ctx.loading || tasks.isPending) return <WidgetFrame title="Daily briefing"><div className="h-20" /></WidgetFrame>;
  const today = ws.clock.date;
  const classes = classesOn(ws.clock.date, ws.clock.weekday, ws.semesterSchedules, ws.semesterCourses, ws.currentSemester)
    .filter((c) => c.schedule.kind !== "office_hours")
    .map((c) => ({ time: c.schedule.start_time, course: c.course.name, kind: c.schedule.kind, location: c.schedule.location }));
  const open = (tasks.data ?? []).filter((t) => t.status !== "completed" && t.status !== "submitted" && t.due_date);
  const facts: BriefingFacts = {
    date: today,
    classes,
    deadlines: open
      .filter((t) => t.due_date! >= today && t.due_date! <= addDaysIso(today, 2))
      .map((t) => ({ title: t.title, when: t.due_date === today ? "today" : t.due_date === addDaysIso(today, 1) ? "tomorrow" : "in 2 days", course: ws.courses.find((c) => c.id === t.course_id)?.name ?? null })),
    overdue: open.filter((t) => t.due_date! < today).length,
    exams: ctx.exams.slice(0, 2).map((e) => ({ name: e.assessment.name, course: e.course.name, days: e.days, readiness: e.readiness.label })),
    dueCards: buildQueue((cards.data ?? []).filter((c) => c.state !== "new"), new Date(), { newLimit: 0, newIntroducedToday: 0 }).length,
    plannedBlocks: ctx.planned.filter((s) => s.session_date === today).sort((a, b) => a.start_time.localeCompare(b.start_time)).map((s) => ({ time: s.start_time, title: s.title })),
    focusMinutesYesterday: minutesPerDay(ctx.focus, today, 2)[0]?.minutes ?? 0,
  };
  const lines = briefingLines(facts);
  const write = async () => {
    setAi("loading");
    try {
      const res = await adviceWithAi<Advice>({ kind: "briefing", facts: lines.join("\n") });
      setAi(res.data);
      await repo.create("ai_usage", { feature: "briefing", model: res.model || "unknown", input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens }).catch(() => undefined);
    } catch {
      setAi(null);
    }
  };
  return (
    <WidgetFrame
      title="Daily briefing"
      action={
        aiReady && ai == null ? (
          <button type="button" onClick={() => void write()} className="text-[11px] text-subtle-foreground hover:text-foreground">
            Write with AI
          </button>
        ) : null
      }
    >
      {ai && ai !== "loading" ? (
        <div className="grid gap-1.5 text-[13px]">
          <p className="font-medium">{ai.headline}</p>
          <ul className="grid gap-1 text-muted-foreground">
            {ai.points.map((p, i) => (
              <li key={i}>• {p}</li>
            ))}
          </ul>
          <p className="text-[11px] text-subtle-foreground">Written by AI from the facts below; check anything important.</p>
          <details className="text-[12px] text-muted-foreground">
            <summary className="cursor-pointer">Facts</summary>
            {lines.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </details>
        </div>
      ) : (
        <ul className="grid gap-1 text-[13px]">
          {lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
          {ai === "loading" ? <li className="text-[12px] text-muted-foreground">Writing…</li> : null}
        </ul>
      )}
    </WidgetFrame>
  );
}

function addDaysIso(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
