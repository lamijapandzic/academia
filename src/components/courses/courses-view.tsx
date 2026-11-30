"use client";

import * as React from "react";
import Link from "next/link";
import { Archive, BookOpenCheck, CalendarClock, ChevronDown, FileText, GraduationCap, Plus, Sparkles } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { SyllabusImportDialog } from "@/components/ai/syllabus-import";
import { TimetableImportDialog } from "@/components/ai/timetable-import";
import { useAiReady } from "@/components/ai/tutor-chat";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CourseDot } from "@/components/academic/course-dot";
import { useShell } from "@/components/shell/shell-context";
import { useInstructors, useUpdatePreferences } from "@/lib/data/hooks";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { creditSummary } from "@/lib/domain/academic";
import { timeToMinutes } from "@/lib/domain/time";
import { formatCredits, formatDateRange } from "@/lib/format";
import { CourseActions } from "./course-actions";
import { Pin } from "lucide-react";

export function CoursesView() {
  const ws = useWorkspace();
  const shell = useShell();
  const instructors = useInstructors();
  const updatePrefs = useUpdatePreferences();
  const sem = ws.currentSemester;
  const usable = ws.semesters.filter((s) => !s.is_archived);
  const aiReady = useAiReady();
  const [importing, setImporting] = React.useState<"syllabus" | "timetable" | null>(null);
  const courses = ws.semesterCourses;
  const archivedHere = ws.courses.filter((c) => c.semester_id === sem?.id && c.is_archived).length;
  const summary = creditSummary(courses);
  const pinned = ws.preferences?.pinned_course_ids ?? [];

  if (!sem) {
    return (
      <>
        <PageHeader title="My Courses" />
        <EmptyState
          icon={GraduationCap}
          title="Create a semester to add courses"
          description="Courses are organised by semester so your history stays tidy as you progress."
          action={<Button onClick={shell.openSemesterDialog}>New semester</Button>}
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="My Courses"
        description={
          <>
            {formatDateRange(sem.start_date, sem.end_date)} · {courses.length} course{courses.length === 1 ? "" : "s"}
            {summary.ects ? ` · ${summary.ects} ECTS` : ""}
            {summary.credits ? ` · ${summary.credits} credits` : ""}
          </>
        }
        actions={
          <>
            {usable.length > 1 ? (
              <Select value={sem.id} onValueChange={(id) => updatePrefs.mutate({ current_semester_id: id })}>
                <SelectTrigger className="h-8 w-48 text-[13px]" aria-label="Semester">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {usable.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            {ws.profile?.university_id === "ius" ? (
              <Button asChild size="sm" variant="secondary">
                <Link href="/courses/catalog">
                  <BookOpenCheck /> Add from IUS catalog
                </Link>
              </Button>
            ) : null}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="secondary">
                  <Sparkles /> Import with AI <ChevronDown />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setImporting("syllabus")}>
                  <FileText /> From a syllabus{aiReady ? "" : " (not set up)"}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setImporting("timetable")}>
                  <CalendarClock /> Timetable from a screenshot or PDF{aiReady ? "" : " (not set up)"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button size="sm" onClick={() => shell.openCourseDialog({ semesterId: sem.id })}>
              <Plus /> New course
            </Button>
          </>
        }
      />

      {courses.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title={`No courses in ${sem.name} yet`}
          description="Add each course you're taking. You can import syllabi automatically once Smart Syllabus Import arrives."
          action={<Button onClick={() => shell.openCourseDialog({ semesterId: sem.id })}>Add your first course</Button>}
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_90px_110px_minmax(0,1.3fr)_40px] gap-4 border-b border-border px-4 py-2 text-[11.5px] font-medium text-subtle-foreground md:grid">
            <span>Course</span>
            <span>Category</span>
            <span>Credits</span>
            <span>Per week</span>
            <span>Instructor</span>
            <span className="sr-only">Actions</span>
          </div>
          <ul className="divide-y divide-border">
            {courses.map((c) => {
              const sessions = ws.semesterSchedules.filter((s) => s.course_id === c.id);
              const minutes = sessions.reduce((sum, s) => sum + timeToMinutes(s.end_time) - timeToMinutes(s.start_time), 0);
              const lead = instructors.data?.find((i) => i.course_id === c.id && (i.role === "professor" || i.role === "lecturer")) ?? instructors.data?.find((i) => i.course_id === c.id);
              return (
                <li key={c.id} className="group relative grid grid-cols-[minmax(0,1fr)_40px] items-center gap-4 px-4 py-3 transition-colors hover:bg-surface-hover md:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_90px_110px_minmax(0,1.3fr)_40px]">
                  <Link href={`/courses/${c.id}`} className="flex min-w-0 items-center gap-3 after:absolute after:inset-0">
                    <CourseDot color={c.color} className="size-2.5" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-[13.5px] font-medium">
                        {c.name}
                        {pinned.includes(c.id) ? <Pin className="size-3 fill-current text-subtle-foreground" aria-label="Pinned" /> : null}
                      </p>
                      <p className="truncate text-[12px] text-muted-foreground md:hidden">
                        {[c.code, formatCredits(c.credits, c.credit_unit), `${sessions.length} sessions/week`].filter(Boolean).join(" · ")}
                      </p>
                      {c.code ? <p className="hidden font-mono text-[11px] text-subtle-foreground md:block">{c.code}</p> : null}
                    </div>
                  </Link>
                  <span className="hidden truncate text-[13px] text-muted-foreground md:block">{c.category ?? "—"}</span>
                  <span className="hidden font-mono text-[12.5px] text-muted-foreground tabular md:block">{c.credits ?? "—"}</span>
                  <span className="hidden text-[12.5px] text-muted-foreground md:block">
                    {sessions.length ? (
                      <>
                        {sessions.length} · <span className="font-mono tabular">{(minutes / 60).toFixed(minutes % 60 ? 1 : 0)}h</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </span>
                  <span className="hidden truncate text-[13px] text-muted-foreground md:block">{lead?.name ?? "—"}</span>
                  <div className="relative z-[1] flex justify-end">
                    <CourseActions course={c} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {archivedHere > 0 ? (
        <Link href="/archive" className="mt-4 inline-flex items-center gap-1.5 text-[12.5px] text-muted-foreground hover:text-foreground">
          <Archive className="size-3.5" /> {archivedHere} archived course{archivedHere === 1 ? "" : "s"} in this semester
        </Link>
      ) : null}
      <SyllabusImportDialog open={importing === "syllabus"} onOpenChange={(o) => !o && setImporting(null)} semesterId={sem.id} />
      <TimetableImportDialog open={importing === "timetable"} onOpenChange={(o) => !o && setImporting(null)} />
    </>
  );
}
