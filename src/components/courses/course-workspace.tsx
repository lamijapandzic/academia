"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { BookOpen, Bot, CalendarCheck, ChartNoAxesColumn, ChevronLeft, ClipboardList, ClipboardX, Clock, FileQuestion, FolderOpen, Layers, LayoutList, Network, NotebookPen, Presentation, Sigma, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CourseDot } from "@/components/academic/course-dot";
import { CourseDialog } from "@/components/academic/course-dialog";
import { qk, useCourses, useInstructors, useRepoMutation, useSchedules, useSemesters } from "@/lib/data/hooks";
import { courseColor } from "@/lib/course-colors";
import { formatCredits, SESSION_KIND_LABEL } from "@/lib/format";
import { timeToMinutes, weekdayName, formatDuration } from "@/lib/domain/time";
import type { Course } from "@/lib/domain/types";
import { CourseActions } from "./course-actions";
import { ListEditor } from "./list-editor";
import { ScheduleTab } from "./schedule-tab";
import { PeopleTab } from "./people-tab";
import { CourseGrades } from "@/components/grades/course-grades";
import { TasksView } from "@/components/tasks/tasks-view";
import { CourseAttendance } from "@/components/attendance/attendance";
import { NotesView } from "@/components/notes/notes-view";
import { LibraryView } from "@/components/library/library-view";
import { FormulasView } from "@/components/formulas/formulas-view";
import { TutorChat } from "@/components/ai/tutor-chat";
import { FlashcardsView } from "@/components/flashcards/flashcards-view";
import { PracticeView } from "@/components/practice/practice-view";
import { MistakesView } from "@/components/mistakes/mistakes-view";
import { KnowledgeMapView } from "@/components/knowledge/knowledge-map";

const PLANNED_TABS = [
  { id: "lectures", label: "Lectures", icon: Presentation, phase: 7 },
] as const;

const TABS = ["overview", "schedule", "people", "grades", "tasks", "attendance", "notes", "materials", "formulas", "flashcards", "practice", "mistakes", "knowledge-map", "tutor", ...PLANNED_TABS.map((t) => t.id)];

export function CourseWorkspace() {
  const { courseId } = useParams<{ courseId: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const courses = useCourses();
  const semesters = useSemesters();
  const course = courses.data?.find((c) => c.id === courseId);
  const tabParam = params.get("tab") ?? "overview";
  const tab = TABS.includes(tabParam) ? tabParam : "overview";

  if (courses.isPending) {
    return (
      <div className="grid gap-4">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  if (!course) {
    return (
      <EmptyState
        icon={BookOpen}
        title="Course not found"
        description="It may have been deleted, or the link is from another account."
        action={
          <Button asChild variant="secondary">
            <Link href="/courses">Back to courses</Link>
          </Button>
        }
      />
    );
  }

  const semester = semesters.data?.find((s) => s.id === course.semester_id);
  const setTab = (t: string) => router.replace(t === "overview" ? `/courses/${course.id}` : `/courses/${course.id}?tab=${t}`, { scroll: false });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="grid gap-4">
        <Link href="/courses" className="inline-flex w-fit items-center gap-1 text-[12.5px] text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-3.5" /> {semester?.name ?? "Courses"}
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg" style={{ background: courseColor(course.color).soft }}>
              <CourseDot color={course.color} className="size-3 rounded-[4px]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.02em] text-balance">{course.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted-foreground">
                {course.code ? <span className="font-mono">{course.code}</span> : null}
                {formatCredits(course.credits, course.credit_unit) ? <span className="tabular">{formatCredits(course.credits, course.credit_unit)}</span> : null}
                {course.category ? <span>{course.category}</span> : null}
                {course.is_archived ? <Badge variant="warning">Archived</Badge> : null}
              </div>
            </div>
          </div>
          <CourseActions course={course} afterDelete={() => router.push("/courses")} />
        </div>
      </div>

      <Tabs value={tab} onValueChange={setTab} className="min-w-0">
        <TabsList aria-label="Course sections">
          <TabsTrigger value="overview">
            <LayoutList /> Overview
          </TabsTrigger>
          <TabsTrigger value="schedule">
            <Clock /> Schedule
          </TabsTrigger>
          <TabsTrigger value="people">
            <Users /> People
          </TabsTrigger>
          <TabsTrigger value="grades">
            <ChartNoAxesColumn /> Grades
          </TabsTrigger>
          <TabsTrigger value="tasks">
            <ClipboardList /> Assignments
          </TabsTrigger>
          <TabsTrigger value="attendance">
            <CalendarCheck /> Attendance
          </TabsTrigger>
          <TabsTrigger value="notes">
            <NotebookPen /> Notes
          </TabsTrigger>
          <TabsTrigger value="materials">
            <FolderOpen /> Materials
          </TabsTrigger>
          <TabsTrigger value="formulas">
            <Sigma /> Formulas
          </TabsTrigger>
          <TabsTrigger value="flashcards">
            <Layers /> Flashcards
          </TabsTrigger>
          <TabsTrigger value="practice">
            <FileQuestion /> Practice
          </TabsTrigger>
          <TabsTrigger value="mistakes">
            <ClipboardX /> Mistakes
          </TabsTrigger>
          <TabsTrigger value="knowledge-map">
            <Network /> Knowledge Map
          </TabsTrigger>
          <TabsTrigger value="tutor">
            <Bot /> AI Tutor
          </TabsTrigger>
          {PLANNED_TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id} className="text-subtle-foreground">
              <t.icon /> {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="pt-6">
          <OverviewTab course={course} onOpenTab={setTab} />
        </TabsContent>
        <TabsContent value="schedule" className="pt-6">
          <ScheduleTab course={course} />
        </TabsContent>
        <TabsContent value="people" className="pt-6">
          <PeopleTab course={course} />
        </TabsContent>
        <TabsContent value="grades" className="pt-6">
          <CourseGrades course={course} />
        </TabsContent>
        <TabsContent value="tasks" className="pt-6">
          <TasksView courseId={course.id} />
        </TabsContent>
        <TabsContent value="attendance" className="pt-6">
          <CourseAttendance course={course} />
        </TabsContent>
        <TabsContent value="notes" className="pt-6">
          <NotesView courseId={course.id} embedded />
        </TabsContent>
        <TabsContent value="materials" className="pt-6">
          <LibraryView courseId={course.id} embedded />
        </TabsContent>
        <TabsContent value="formulas" className="pt-6">
          <FormulasView courseId={course.id} embedded />
        </TabsContent>
        <TabsContent value="flashcards" className="pt-6">
          <FlashcardsView courseId={course.id} embedded />
        </TabsContent>
        <TabsContent value="practice" className="pt-6">
          <PracticeView courseId={course.id} embedded />
        </TabsContent>
        <TabsContent value="mistakes" className="pt-6">
          <MistakesView courseId={course.id} embedded />
        </TabsContent>
        <TabsContent value="knowledge-map" className="pt-6">
          <KnowledgeMapView courseId={course.id} embedded />
        </TabsContent>
        <TabsContent value="tutor" className="pt-6">
          <TutorChat scope={{ courseId: course.id }} course={{ name: course.name, code: course.code }} />
        </TabsContent>
        {PLANNED_TABS.map((t) => (
          <TabsContent key={t.id} value={t.id} className="pt-6">
            <EmptyState
              icon={t.icon}
              title={`${t.label} — coming in Phase ${t.phase}`}
              description={`Course-specific ${t.label.toLowerCase()} will live here and connect to the rest of ${course.name}'s workspace.`}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function OverviewTab({ course, onOpenTab }: { course: Course; onOpenTab: (t: string) => void }) {
  const [editing, setEditing] = React.useState(false);
  const schedules = useSchedules();
  const instructors = useInstructors();
  const update = useRepoMutation((repo, patch: Partial<Course>) => repo.updateCourse(course.id, patch), { invalidate: [qk.courses] });
  const sessions = (schedules.data ?? []).filter((s) => s.course_id === course.id).sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time));
  const people = (instructors.data ?? []).filter((i) => i.course_id === course.id);
  const weekly = sessions.reduce((m, s) => m + timeToMinutes(s.end_time) - timeToMinutes(s.start_time), 0);

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="grid content-start gap-8">
        <section className="grid gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[12.5px] font-medium text-muted-foreground">About</h2>
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              Edit
            </Button>
          </div>
          {course.description ? (
            <p className="max-w-prose text-[14px] leading-relaxed whitespace-pre-line">{course.description}</p>
          ) : (
            <button type="button" onClick={() => setEditing(true)} className="w-fit text-left text-[13.5px] text-subtle-foreground hover:text-foreground">
              Add a description…
            </button>
          )}
        </section>
        <ListEditor
          label="Learning objectives"
          items={course.learning_objectives}
          onChange={(learning_objectives) => update.mutate({ learning_objectives })}
          placeholder="e.g. Apply conservation of momentum to collisions"
          emptyText="What should you be able to do by the end of the course?"
        />
        <div className="grid gap-8 md:grid-cols-2">
          <ListEditor
            label="Required textbooks"
            items={course.textbooks}
            onChange={(textbooks) => update.mutate({ textbooks })}
            placeholder="Title, author, edition"
            emptyText="No textbooks added."
          />
          <ListEditor
            label="Prerequisites"
            items={course.prerequisites}
            onChange={(prerequisites) => update.mutate({ prerequisites })}
            placeholder="e.g. Calculus I"
            emptyText="No prerequisites added."
          />
        </div>
      </div>

      <aside className="grid content-start gap-4">
        <div className="rounded-lg border border-border bg-surface p-4">
          <dl className="grid gap-3 text-[13px]">
            <InfoRow label="Usual room" value={course.room} />
            <InfoRow label="Credits" value={formatCredits(course.credits, course.credit_unit)} mono />
            <InfoRow label="Target grade" value={course.target_grade != null ? `${course.target_grade}%` : null} mono />
            <InfoRow label="Category" value={course.category} />
          </dl>
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-[12.5px] font-medium text-muted-foreground">Weekly schedule</h3>
            {weekly ? <span className="font-mono text-[11px] text-subtle-foreground tabular">{formatDuration(weekly)}</span> : null}
          </div>
          {sessions.length === 0 ? (
            <button type="button" onClick={() => onOpenTab("schedule")} className="text-[13px] text-subtle-foreground hover:text-foreground">
              Add lectures and tutorials →
            </button>
          ) : (
            <ul className="grid gap-2 text-[13px]">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-baseline justify-between gap-2">
                  <span>
                    {weekdayName(s.weekday, "short")} · {SESSION_KIND_LABEL[s.kind]}
                  </span>
                  <span className="font-mono text-[12px] text-muted-foreground tabular">
                    {s.start_time}–{s.end_time}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="rounded-lg border border-border bg-surface p-4">
          <h3 className="mb-3 text-[12.5px] font-medium text-muted-foreground">People</h3>
          {people.length === 0 ? (
            <button type="button" onClick={() => onOpenTab("people")} className="text-[13px] text-subtle-foreground hover:text-foreground">
              Add your professor →
            </button>
          ) : (
            <ul className="grid gap-2.5 text-[13px]">
              {people.map((p) => (
                <li key={p.id}>
                  <p className="font-medium">{p.name}</p>
                  {p.office_hours ? <p className="text-[12px] text-muted-foreground">Office hours: {p.office_hours}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
      <CourseDialog open={editing} onOpenChange={setEditing} course={course} />
    </div>
  );
}

function InfoRow({ label, value, mono }: { label: string; value: string | null | undefined; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={mono ? "font-mono text-[12.5px] tabular" : "text-right"}>{value || <span className="text-subtle-foreground">—</span>}</dd>
    </div>
  );
}
