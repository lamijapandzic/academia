"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CalendarPlus, ChevronLeft, ChevronRight, Download, FileUp, ListFilter, MoreHorizontal, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CourseDot } from "@/components/academic/course-dot";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { buildAgenda, buildIcs, findConflicts, type CalendarItem, type CalendarSource } from "@/lib/domain/calendar";
import { addDays, browserTimeZone, minutesToTime, timeToMinutes } from "@/lib/domain/time";
import type { CalendarEvent } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/use-i18n";
import type { MessageKey } from "@/lib/i18n/messages";

import { rangeFor, shift, SOURCE_LABEL, type CalendarViewMode } from "./calendar-shared";
import { AgendaList, MonthGrid, SemesterGrid, TimeGrid, type ItemHandlers } from "./calendar-views";
import { EventDialog, type EventDraft } from "./event-dialog";
import { IcsImportDialog } from "./ics-import-dialog";
import { useAutoRefreshSubscriptions } from "@/lib/calendar/use-subscriptions";

const VIEWS: { id: CalendarViewMode; label: string; key: string }[] = [
  { id: "day", label: "Day", key: "D" },
  { id: "week", label: "Week", key: "W" },
  { id: "month", label: "Month", key: "M" },
  { id: "agenda", label: "Agenda", key: "A" },
  { id: "semester", label: "Semester", key: "S" },
];

export function CalendarView() {
  const t = useT();
  const ws = useWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  useAutoRefreshSubscriptions(ws.profile?.timezone || browserTimeZone());
  const events = useEntities("calendar_events");
  const assessments = useEntities("assessments");
  const tasks = useEntities("tasks");
  const attendance = useEntities("attendance_records");
  const eventsM = useEntityMutations("calendar_events");
  const attendanceM = useEntityMutations("attendance_records");

  const today = ws.clock.date;
  const view = (VIEWS.some((v) => v.id === params.get("view")) ? params.get("view") : "week") as CalendarViewMode;
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") ?? "") ? params.get("date")! : today;
  const [sources, setSources] = React.useState<Set<CalendarSource>>(new Set(["event", "class", "assessment", "task", "study"]));
  const [hiddenCourses, setHiddenCourses] = React.useState<Set<string>>(new Set());
  const [query, setQuery] = React.useState("");
  const [dialog, setDialog] = React.useState<{ open: boolean; event: CalendarEvent | null; draft: EventDraft | null; occurrence?: string | null }>({ open: false, event: null, draft: null });
  const [importOpen, setImportOpen] = React.useState(() => params.get("import") === "ics");
  // "?new=1" (from quick create / the command palette) opens the new-event dialog once.
  const wantsNew = params.get("new") === "1";
  const [handledNew, setHandledNew] = React.useState(false);
  if (wantsNew && !handledNew) {
    setHandledNew(true);
    setDialog({ open: true, event: null, draft: { start_date: today } });
  } else if (!wantsNew && handledNew) {
    setHandledNew(false);
  }
  React.useEffect(() => {
    if (!wantsNew) return;
    const p = new URLSearchParams(params.toString());
    p.delete("new");
    router.replace(`/calendar?${p.toString()}`, { scroll: false });
  }, [wantsNew, params, router]);

  const go = (next: { view?: CalendarViewMode; date?: string }) => {
    const p = new URLSearchParams(params.toString());
    if (next.view) p.set("view", next.view);
    if (next.date) p.set("date", next.date);
    router.replace(`/calendar?${p.toString()}`, { scroll: false });
  };

  const studySessions = useEntities("study_sessions");
  const semester = ws.currentSemester;
  const range = rangeFor(view, anchor, semester);
  const courseMap = React.useMemo(() => new Map(ws.courses.map((c) => [c.id, c])), [ws.courses]);
  const all = React.useMemo(
    () =>
      buildAgenda(
        {
          events: events.data ?? [],
          schedules: ws.allSchedules,
          courses: ws.courses,
          semesters: ws.semesters,
          assessments: assessments.data ?? [],
          tasks: tasks.data ?? [],
          attendance: attendance.data ?? [],
          studySessions: studySessions.data ?? [],
        },
        addDays(range.from, -1),
        addDays(range.to, 1),
      ),
    [events.data, assessments.data, tasks.data, attendance.data, studySessions.data, ws, range.from, range.to],
  );
  const items = all.filter(
    (i) =>
      sources.has(i.source) &&
      (!i.course_id || !hiddenCourses.has(i.course_id)) &&
      (!query || `${i.title} ${i.location ?? ""}`.toLowerCase().includes(query.toLowerCase())),
  );
  const conflicts = findConflicts(items.filter((i) => i.date >= range.from && i.date <= range.to));

  const handlers: ItemHandlers = {
    onEdit: (item) => {
      const ev = events.data?.find((e) => e.id === item.source_id) ?? null;
      setDialog({ open: true, event: ev, draft: null, occurrence: item.date });
    },
    onCreate: (date, start) =>
      setDialog({ open: true, event: null, draft: start == null ? { start_date: date, all_day: true } : { start_date: date, start_time: minutesToTime(start), end_time: minutesToTime(Math.min(start + 60, 23 * 60 + 45)) } }),
    onMove: (item, date, start) => {
      const ev = events.data?.find((e) => e.id === item.source_id);
      if (!ev || ev.all_day || !ev.start_time || !ev.end_time) return;
      const duration = timeToMinutes(ev.end_time) - timeToMinutes(ev.start_time);
      const end = Math.min(start + duration, 24 * 60 - 1);
      const dayShift = Math.round((Date.parse(date) - Date.parse(item.date)) / 86_400_000);
      eventsM.update.mutate(
        {
          id: ev.id,
          patch: { start_time: minutesToTime(start), end_time: minutesToTime(end), start_date: addDays(ev.start_date, dayShift), end_date: addDays(ev.end_date, dayShift) },
        },
        {
          onSuccess: () => {
            const moved = { ...item, date, start_minutes: start, end_minutes: end };
            const clash = all.filter((o) => o.key !== item.key && !o.all_day && !o.cancelled && o.source !== "task" && o.date === date && o.start_minutes! < end && start < (o.end_minutes ?? 0));
            toast.success(`${ev.recurrence ? "All occurrences moved" : "Moved"} to ${formatDate(moved.date, { weekday: "short", day: "numeric", month: "short" })}, ${minutesToTime(start)}`, {
              description: clash.length ? `Overlaps with ${clash.map((c) => c.title).join(", ")}.` : undefined,
            });
          },
        },
      );
    },
    onToggleCancelled: (item) => {
      const existing = attendance.data?.find((a) => a.schedule_id === item.source_id && a.session_date === item.date);
      const schedule = ws.allSchedules.find((s) => s.id === item.source_id);
      if (!schedule) return;
      if (existing?.status === "cancelled") attendanceM.remove.mutate(existing.id);
      else if (existing) attendanceM.update.mutate({ id: existing.id, patch: { status: "cancelled" } });
      else attendanceM.create.mutate({ course_id: schedule.course_id, schedule_id: schedule.id, session_date: item.date, kind: schedule.kind, status: "cancelled" });
    },
    onOpenDay: (date) => go({ view: "day", date }),
  };

  const exportIcs = () => {
    const ics = buildIcs(
      { events: events.data ?? [], schedules: ws.allSchedules, courses: ws.courses, semesters: ws.semesters, assessments: assessments.data ?? [] },
      { timeZone: ws.profile?.timezone || browserTimeZone(), calendarName: "Academia" },
    );
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `academia-${today}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Calendar exported", { description: "Import the .ics file into Google Calendar, Outlook or Apple Calendar." });
  };

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || document.querySelector("[role=dialog]")) return;
      const v = VIEWS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
      if (v) go({ view: v.id });
      else if (e.key === "t") go({ date: today });
      else if (e.key === "ArrowLeft" || e.key === "j") go({ date: shift(view, anchor, -1) });
      else if (e.key === "ArrowRight" || e.key === "k") go({ date: shift(view, anchor, 1) });
      else if (e.key === "n") setDialog({ open: true, event: null, draft: { start_date: anchor } });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const title =
    view === "day"
      ? formatDate(anchor, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : view === "week"
        ? `${formatDate(range.from, { day: "numeric", month: "short" })} – ${formatDate(range.to, { day: "numeric", month: "short", year: "numeric" })}`
        : view === "month"
          ? formatDate(`${anchor.slice(0, 7)}-01`, { month: "long", year: "numeric" })
          : view === "agenda"
            ? `Next 30 days from ${formatDate(anchor, { day: "numeric", month: "short" })}`
            : (semester?.name ?? "Semester");

  const loading = events.isPending || assessments.isPending || tasks.isPending;

  return (
    <div className="grid gap-4">
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <h1 className="sr-only">Calendar</h1>
          <Button variant="secondary" size="sm" onClick={() => go({ date: today })}>
            Today
          </Button>
          {view !== "semester" ? (
            <div className="flex">
              <Button variant="ghost" size="icon-sm" aria-label="Previous" onClick={() => go({ date: shift(view, anchor, -1) })}>
                <ChevronLeft />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Next" onClick={() => go({ date: shift(view, anchor, 1) })}>
                <ChevronRight />
              </Button>
            </div>
          ) : null}
          <p className="text-[17px] font-semibold tracking-[-0.015em]" aria-live="polite">
            {title}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Calendar view" className="flex h-8 items-center rounded-md border border-border bg-surface p-0.5">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                role="tab"
                aria-selected={view === v.id}
                onClick={() => go({ view: v.id })}
                title={`${t(`calendar.${v.id}` as MessageKey)} (${v.key})`}
                className={cn("h-full rounded-[5px] px-2.5 text-[12.5px]", view === v.id ? "bg-surface-2 font-medium" : "text-muted-foreground hover:text-foreground")}
              >
                {t(`calendar.${v.id}` as MessageKey)}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-subtle-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search events" className="h-8 w-36 pl-8 text-[13px]" aria-label="Search events" />
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="secondary" size="sm">
                <ListFilter /> Filter
                {sources.size < 5 || hiddenCourses.size ? <span className="size-1.5 rounded-full bg-primary" /> : null}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-64">
              <p className="mb-2 text-[11.5px] font-medium text-subtle-foreground">Show</p>
              <div className="grid gap-2">
                {(Object.keys(SOURCE_LABEL) as CalendarSource[]).map((s) => (
                  <label key={s} className="flex items-center gap-2 text-[13px]">
                    <Checkbox checked={sources.has(s)} onCheckedChange={(v) => setSources((cur) => toggle(cur, s, v === true))} /> {SOURCE_LABEL[s]}
                  </label>
                ))}
              </div>
              {ws.semesterCourses.length ? (
                <>
                  <p className="mt-4 mb-2 text-[11.5px] font-medium text-subtle-foreground">Courses</p>
                  <div className="grid gap-2">
                    {ws.semesterCourses.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 text-[13px]">
                        <Checkbox checked={!hiddenCourses.has(c.id)} onCheckedChange={(v) => setHiddenCourses((cur) => toggle(cur, c.id, v !== true))} />
                        <CourseDot color={c.color} /> <span className="truncate">{c.name}</span>
                      </label>
                    ))}
                  </div>
                </>
              ) : null}
            </PopoverContent>
          </Popover>
          <Button size="sm" onClick={() => setDialog({ open: true, event: null, draft: { start_date: view === "day" ? anchor : today < range.from || today > range.to ? range.from : today } })}>
            <CalendarPlus /> New event
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="More calendar actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuItem onSelect={() => setImportOpen(true)}>
                <FileUp /> Import .ics file…
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={exportIcs}>
                <Download /> Export as .ics
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Sync</DropdownMenuLabel>
              <DropdownMenuItem disabled>
                Google Calendar <DropdownMenuShortcut>Phase 7</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem disabled>
                Microsoft Outlook <DropdownMenuShortcut>Phase 7</DropdownMenuShortcut>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {conflicts.length ? (
        <details className="rounded-md border border-warning/30 bg-warning/8 px-3 py-2 text-[12.5px]">
          <summary className="flex cursor-pointer items-center gap-2 [&::-webkit-details-marker]:hidden">
            <AlertTriangle className="size-3.5 text-warning" /> {conflicts.length} overlapping item{conflicts.length === 1 ? "" : "s"} in this view
          </summary>
          <ul className="mt-2 grid gap-1 pl-5">
            {conflicts.map((c) => (
              <li key={`${c.a.key}|${c.b.key}`}>
                {formatDate(c.date, { weekday: "short", day: "numeric", month: "short" })}: {c.a.title} and {c.b.title} overlap by {c.overlap_minutes} min
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {loading ? (
        <Skeleton className="h-[520px]" />
      ) : view === "week" || view === "day" ? (
        <TimeGrid days={view === "day" ? [anchor] : Array.from({ length: 7 }, (_, i) => addDays(range.from, i))} items={items} courses={courseMap} handlers={handlers} today={today} nowMinutes={ws.clock.minutes} />
      ) : view === "month" ? (
        <MonthGrid from={range.from} month={anchor.slice(0, 7)} items={items} courses={courseMap} handlers={handlers} today={today} />
      ) : view === "agenda" ? (
        <AgendaList from={range.from} to={range.to} items={items} courses={courseMap} handlers={handlers} today={today} />
      ) : semester ? (
        <SemesterGrid semester={semester} items={items} handlers={handlers} today={today} />
      ) : (
        <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-[13px] text-muted-foreground">Create a semester to see the semester overview.</p>
      )}

      <p className="text-[11.5px] text-muted-foreground">
        {view === "week" || view === "day" ? "Double-click an empty slot to add an event; drag your own events to reschedule them. " : ""}
        Keyboard: D/W/M/A/S switch views, ←/→ move, T jumps to today, N creates an event. Times shown in {ws.profile?.timezone ?? browserTimeZone()}.
      </p>

      <EventDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        event={dialog.event}
        draft={dialog.draft}
        occurrenceDate={dialog.occurrence}
        courses={ws.courses.filter((c) => !c.is_archived)}
        agenda={all}
      />
      <IcsImportDialog open={importOpen} onOpenChange={setImportOpen} timeZone={ws.profile?.timezone || browserTimeZone()} />
    </div>
  );
}

function toggle<T>(set: Set<T>, value: T, on: boolean): Set<T> {
  const next = new Set(set);
  if (on) next.add(value);
  else next.delete(value);
  return next;
}

export type { CalendarItem };
