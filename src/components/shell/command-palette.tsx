"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { useT } from "@/lib/i18n/use-i18n";
import type { MessageKey } from "@/lib/i18n/messages";
import { Dialog as DialogPrimitive } from "radix-ui";
import { BookPlus, CalendarClock, CalendarPlus, CalendarRange, ChartNoAxesColumn, Circle, FilePlus2, FileText, GraduationCap, Keyboard, LayoutGrid, ListTodo, LogOut, Moon, NotebookPen, PanelLeft, Search, Sigma, Sun } from "lucide-react";
import { searchItems, type SearchItem } from "@/lib/domain/search";
import { useEntities } from "@/lib/data/hooks";
import { isDone } from "@/lib/domain/tasks";
import { upcomingExams } from "@/lib/domain/upcoming";
import { formatDate } from "@/lib/format";
import { useTheme } from "next-themes";
import { ALL_NAV_ITEMS, isAvailable } from "@/lib/navigation";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { useUpdatePreferences } from "@/lib/data/hooks";
import { useRepository } from "@/lib/data/provider";
import { CourseDot } from "@/components/academic/course-dot";
import { Kbd } from "@/components/ui/kbd";
import { useShell } from "./shell-context";
import { signOutEverywhere } from "./sign-out";

const itemClass =
  "flex h-9 cursor-default select-none items-center gap-2.5 rounded-md px-2.5 text-[13px] text-foreground outline-none data-[selected=true]:bg-surface-2 data-[disabled=true]:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";
const groupClass =
  "[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-subtle-foreground";

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useT();
  const router = useRouter();
  const shell = useShell();
  const repo = useRepository();
  const ws = useWorkspace();
  const { resolvedTheme, setTheme } = useTheme();
  const updatePrefs = useUpdatePreferences();
  const [search, setSearch] = React.useState("");
  const tasks = useEntities("tasks");
  const assessments = useEntities("assessments");
  const openTasks = (tasks.data ?? []).filter((t) => !isDone(t));
  const exams = upcomingExams(assessments.data ?? [], ws.courses, ws.clock.date);
  const notes = useEntities("notes");
  const documents = useEntities("documents");
  const formulas = useEntities("formulas");
  // Full-text search over notes, documents and formulas (cmdk's own filter only sees item labels).
  const knowledge = React.useMemo(() => {
    if (search.trim().length < 2) return [];
    const courseName = (id: string | null) => ws.courses.find((c) => c.id === id)?.name;
    const items: SearchItem[] = [
      ...(notes.data ?? []).filter((n) => !n.is_archived).map((n) => ({ kind: "note" as const, id: n.id, title: n.title, body: n.content_text, meta: courseName(n.course_id), href: `/notes/${n.id}` })),
      ...(documents.data ?? []).map((d) => ({ kind: "document" as const, id: d.id, title: d.title, body: d.extracted_text ?? "", meta: courseName(d.course_id), href: `/library/${d.id}` })),
      ...(formulas.data ?? []).map((f) => ({
        kind: "formula" as const,
        id: f.id,
        title: f.name,
        body: [f.latex, f.description, ...f.variables.map((v) => `${v.symbol} ${v.meaning}`)].filter(Boolean).join("\n"),
        meta: courseName(f.course_id),
        href: f.course_id ? `/courses/${f.course_id}?tab=formulas` : "/formulas",
      })),
    ];
    return searchItems(items, search, 12);
  }, [search, notes.data, documents.data, formulas.data, ws.courses]);

  const run = (fn: () => void) => {
    onOpenChange(false);
    setSearch("");
    // Let the dialog close before navigating or opening another dialog.
    window.setTimeout(fn, 0);
  };

  const courses = ws.courses.filter((c) => !c.is_archived);
  const semesterName = (id: string) => ws.semesters.find((s) => s.id === id)?.name ?? "";

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay data-slot="overlay" className="fixed inset-0 z-50 bg-[var(--overlay)]" />
        <DialogPrimitive.Content
          data-slot="content"
          aria-describedby={undefined}
          className="fixed top-[12vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface shadow-lg outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
          <Command loop label="Command palette" className="flex flex-col">
            <div className="flex items-center gap-2.5 border-b border-border px-3.5">
              <Search className="size-4 text-subtle-foreground" />
              <Command.Input
                value={search}
                onValueChange={setSearch}
                placeholder={t("palette.placeholder")}
                className="h-12 flex-1 bg-transparent text-[14px] outline-none placeholder:text-subtle-foreground"
              />
              <Kbd>Esc</Kbd>
            </div>
            <Command.List className="max-h-[min(60vh,420px)] overflow-y-auto p-1.5 scrollbar-thin">
              <Command.Empty className="py-10 text-center text-[13px] text-muted-foreground">{t("palette.noResults", { query: search })}</Command.Empty>

              {courses.length > 0 ? (
                <Command.Group heading="Courses" className={groupClass}>
                  {courses.map((c) => (
                    <Command.Item
                      key={c.id}
                      value={`course ${c.name} ${c.code ?? ""} ${c.id}`}
                      onSelect={() => run(() => router.push(`/courses/${c.id}`))}
                      className={itemClass}
                    >
                      <span className="flex size-4 items-center justify-center">
                        <CourseDot color={c.color} />
                      </span>
                      <span className="truncate">{c.name}</span>
                      {c.code ? <span className="font-mono text-[11px] text-subtle-foreground">{c.code}</span> : null}
                      <span className="ml-auto truncate text-[11px] text-subtle-foreground">{semesterName(c.semester_id)}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : null}

              {exams.length ? (
                <Command.Group heading="Upcoming exams" className={groupClass}>
                  {exams.slice(0, 8).map((e) => (
                    <Command.Item key={e.assessment.id} value={`exam ${e.assessment.name} ${e.course.name} ${e.assessment.id}`} onSelect={() => run(() => router.push(`/courses/${e.course.id}?tab=grades`))} className={itemClass}>
                      <GraduationCap /> {e.assessment.name}
                      <span className="truncate text-[11px] text-subtle-foreground">{e.course.name}</span>
                      <span className="ml-auto text-[11px] text-subtle-foreground">{e.days === 0 ? "Today" : `in ${e.days} d`}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : null}

              {knowledge.length ? (
                <Command.Group heading="Notes, documents and formulas" className={groupClass} forceMount>
                  {knowledge.map((h) => {
                    const Icon = h.kind === "note" ? NotebookPen : h.kind === "document" ? FileText : Sigma;
                    return (
                      <Command.Item key={`${h.kind}-${h.id}`} forceMount value={`${h.kind} ${h.title} ${h.id}`} onSelect={() => run(() => router.push(h.href))} className={`${itemClass} h-auto min-h-9 py-1.5`}>
                        <Icon />
                        <span className="grid min-w-0">
                          <span className="truncate">{h.title}</span>
                          {h.snippet ? (
                            <span className="truncate text-[11.5px] text-muted-foreground">
                              {h.snippet.text.slice(0, h.snippet.start)}
                              <mark className="rounded-sm bg-warning/20 text-foreground">{h.snippet.text.slice(h.snippet.start, h.snippet.end)}</mark>
                              {h.snippet.text.slice(h.snippet.end)}
                            </span>
                          ) : null}
                        </span>
                        {h.meta ? <span className="ml-auto shrink-0 text-[11px] text-subtle-foreground">{h.meta}</span> : null}
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              ) : null}

              {openTasks.length && search ? (
                <Command.Group heading="Tasks" className={groupClass}>
                  {openTasks.slice(0, 50).map((t) => (
                    <Command.Item key={t.id} value={`task ${t.title} ${t.tags.join(" ")} ${t.id}`} onSelect={() => run(() => router.push(`/tasks?task=${t.id}`))} className={itemClass}>
                      <Circle /> <span className="truncate">{t.title}</span>
                      {t.due_date ? <span className="ml-auto text-[11px] text-subtle-foreground">{formatDate(t.due_date, { day: "numeric", month: "short" })}</span> : null}
                    </Command.Item>
                  ))}
                </Command.Group>
              ) : null}

              <Command.Group heading={t("palette.actions")} className={groupClass}>
                <Command.Item value="new course create add" onSelect={() => run(() => shell.openCourseDialog({ semesterId: ws.currentSemester?.id }))} className={itemClass}>
                  <BookPlus /> New course
                </Command.Item>
                <Command.Item value="new semester create term" onSelect={() => run(shell.openSemesterDialog)} className={itemClass}>
                  <CalendarPlus /> New semester
                </Command.Item>
                <Command.Item value="new task create assignment todo capture" onSelect={() => run(() => router.push("/tasks?new=1"))} className={itemClass}>
                  <ListTodo /> New task
                </Command.Item>
                <Command.Item value="new event create calendar schedule" onSelect={() => run(() => router.push("/calendar?new=1"))} className={itemClass}>
                  <CalendarClock /> New calendar event
                </Command.Item>
                <Command.Item value="new note write create page" onSelect={() => run(() => router.push("/notes?new=1"))} className={itemClass}>
                  <NotebookPen /> New note
                </Command.Item>
                <Command.Item value="upload document file pdf library slides" onSelect={() => run(() => router.push("/library"))} className={itemClass}>
                  <FilePlus2 /> Upload a document
                </Command.Item>
                <Command.Item value="new formula equation latex" onSelect={() => run(() => router.push("/formulas?new=1"))} className={itemClass}>
                  <Sigma /> New formula
                </Command.Item>
                {ws.semesterCourses.map((c) => (
                  <Command.Item key={`grade-${c.id}`} value={`add grade score result ${c.name} ${c.code ?? ""}`} onSelect={() => run(() => router.push(`/courses/${c.id}?tab=grades`))} className={itemClass}>
                    <ChartNoAxesColumn /> Add grades in {c.name}
                  </Command.Item>
                ))}
                <Command.Item value="customize dashboard widgets layout" onSelect={() => run(() => router.push("/overview?customize=1"))} className={itemClass}>
                  <LayoutGrid /> Customize dashboard
                </Command.Item>
                <Command.Item
                  value="toggle theme dark light mode appearance"
                  onSelect={() =>
                    run(() => {
                      const next = resolvedTheme === "dark" ? "light" : "dark";
                      setTheme(next);
                      updatePrefs.mutate({ theme: next });
                    })
                  }
                  className={itemClass}
                >
                  {resolvedTheme === "dark" ? <Sun /> : <Moon />} Switch to {resolvedTheme === "dark" ? "light" : "dark"} theme
                </Command.Item>
                <Command.Item value="toggle sidebar collapse expand" onSelect={() => run(shell.toggleSidebar)} className={itemClass}>
                  <PanelLeft /> Toggle sidebar
                </Command.Item>
                <Command.Item value="keyboard shortcuts help" onSelect={() => run(shell.openShortcuts)} className={itemClass}>
                  <Keyboard /> Keyboard shortcuts
                </Command.Item>
              </Command.Group>

              {ws.semesters.filter((s) => !s.is_archived).length > 1 ? (
                <Command.Group heading="Switch semester" className={groupClass}>
                  {ws.semesters
                    .filter((s) => !s.is_archived)
                    .map((s) => (
                      <Command.Item
                        key={s.id}
                        value={`semester switch ${s.name} ${s.id}`}
                        onSelect={() => run(() => updatePrefs.mutate({ current_semester_id: s.id }))}
                        className={itemClass}
                      >
                        <CalendarRange /> {s.name}
                        {s.id === ws.currentSemester?.id ? <span className="ml-auto text-[11px] text-subtle-foreground">Current</span> : null}
                      </Command.Item>
                    ))}
                </Command.Group>
              ) : null}

              <Command.Group heading={t("palette.navigate")} className={groupClass}>
                {ALL_NAV_ITEMS.map((item) => (
                  <Command.Item
                    key={item.id}
                    value={`go ${item.label} ${t(`nav.${item.id}` as MessageKey)} ${item.description}`}
                    onSelect={() => run(() => router.push(item.href))}
                    className={itemClass}
                  >
                    <item.icon /> {t(`nav.${item.id}` as MessageKey)}
                    {!isAvailable(item) ? <span className="ml-auto text-[11px] text-subtle-foreground">Coming soon</span> : null}
                  </Command.Item>
                ))}
                <Command.Item value="go semesters manage" onSelect={() => run(() => router.push("/semesters"))} className={itemClass}>
                  <CalendarRange /> Semesters
                </Command.Item>
              </Command.Group>

              <Command.Group heading="Account" className={groupClass}>
                <Command.Item value="sign out log out leave" onSelect={() => run(() => void signOutEverywhere(repo))} className={itemClass}>
                  <LogOut /> {repo.mode === "local" ? "Leave this workspace" : "Sign out"}
                </Command.Item>
              </Command.Group>
            </Command.List>
            <div className="flex items-center gap-3 border-t border-border px-3.5 py-2 text-[11px] text-subtle-foreground">
              <span className="flex items-center gap-1">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> navigate
              </span>
              <span className="flex items-center gap-1">
                <Kbd>↵</Kbd> open
              </span>
            </div>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
