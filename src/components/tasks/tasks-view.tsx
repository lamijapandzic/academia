"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DndContext, KeyboardSensor, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { Columns3, Inbox, List, ListChecks, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { CourseDot } from "@/components/academic/course-dot";
import { useEntities } from "@/lib/data/hooks";
import { compareTasks, groupTasks, isDone, isOverdue, parseQuickCapture, TASK_GROUP_LABEL } from "@/lib/domain/tasks";
import { addDays } from "@/lib/domain/time";
import { TASK_PRIORITIES, TASK_STATUSES, type Task } from "@/lib/domain/types";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { PRIORITY_LABEL, STATUS_LABEL } from "./task-labels";
import { TaskRow } from "./task-list";
import { TaskSheet } from "./task-sheet";
import { useTaskActions } from "./use-task-actions";

const VIEWS = [
  { id: "all", label: "All" },
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "overdue", label: "Overdue" },
  { id: "inbox", label: "Inbox" },
] as const;
type View = (typeof VIEWS)[number]["id"];
type GroupBy = "date" | "course" | "priority" | "status";

export function TasksView({ courseId }: { courseId?: string }) {
  const ws = useWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  const tasks = useEntities("tasks");
  const actions = useTaskActions();
  const embedded = Boolean(courseId);

  const view = (VIEWS.some((v) => v.id === params.get("view")) ? params.get("view") : "all") as View;
  const layout = params.get("layout") === "board" ? "board" : "list";
  const [groupBy, setGroupBy] = React.useState<GroupBy>("date");
  const [course, setCourse] = React.useState<string>(courseId ?? "all");
  const [priority, setPriority] = React.useState<string>("all");
  const [query, setQuery] = React.useState("");
  const [showDone, setShowDone] = React.useState(false);
  const [capture, setCapture] = React.useState("");
  const [openId, setOpenId] = React.useState<string | null>(params.get("task"));
  const captureRef = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (params.get("new") === "1") captureRef.current?.focus();
  }, [params]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    const qs = next.toString();
    router.replace(qs ? `?${qs}` : "?", { scroll: false });
  };

  const today = ws.clock.date;
  const now = ws.clock.minutes;
  const courseById = new Map(ws.courses.map((c) => [c.id, c]));

  const filtered = (tasks.data ?? []).filter((t) => {
    if (course !== "all" && (course === "none" ? t.course_id !== null : t.course_id !== course)) return false;
    if (priority !== "all" && t.priority !== priority) return false;
    if (query && !`${t.title} ${t.description ?? ""} ${t.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase())) return false;
    if (view === "today") return !isDone(t) && t.due_date != null && t.due_date <= today;
    if (view === "upcoming") return !isDone(t) && t.due_date != null && t.due_date > today && t.due_date <= addDays(today, 14);
    if (view === "overdue") return isOverdue(t, today, now);
    if (view === "inbox") return !isDone(t) && !t.course_id && !t.due_date;
    if (!showDone && isDone(t) && layout === "list") return false;
    return true;
  });

  const onCapture = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseQuickCapture(capture, today);
    if (!parsed.title) return;
    actions.create.mutate(
      {
        title: parsed.title,
        priority: parsed.priority ?? "medium",
        tags: parsed.tags,
        due_date: parsed.due_date ?? (view === "today" ? today : null),
        course_id: courseId ?? (course !== "all" && course !== "none" ? course : null),
      },
      { onSuccess: () => setCapture("") },
    );
  };

  const groups: { key: string; label: React.ReactNode; tasks: Task[] }[] = (() => {
    if (groupBy === "date") return groupTasks(filtered, today, now).map((g) => ({ key: g.group, label: TASK_GROUP_LABEL[g.group], tasks: g.tasks }));
    const sorted = [...filtered].sort(compareTasks);
    if (groupBy === "course") {
      const keys = [...new Set(sorted.map((t) => t.course_id ?? "none"))];
      return keys.map((k) => {
        const c = courseById.get(k);
        return {
          key: k,
          label: c ? (
            <span className="flex items-center gap-2">
              <CourseDot color={c.color} /> {c.name}
            </span>
          ) : (
            "No course"
          ),
          tasks: sorted.filter((t) => (t.course_id ?? "none") === k),
        };
      });
    }
    if (groupBy === "priority") return [...TASK_PRIORITIES].reverse().map((p) => ({ key: p, label: PRIORITY_LABEL[p], tasks: sorted.filter((t) => t.priority === p) })).filter((g) => g.tasks.length);
    return TASK_STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s], tasks: sorted.filter((t) => t.status === s) })).filter((g) => g.tasks.length);
  })();

  const counts = {
    overdue: (tasks.data ?? []).filter((t) => isOverdue(t, today, now) && (!courseId || t.course_id === courseId)).length,
    inbox: (tasks.data ?? []).filter((t) => !isDone(t) && !t.course_id && !t.due_date).length,
  };

  return (
    <>
      {!embedded ? <PageHeader title="Tasks" description="Assignments and to-dos across your courses. Linked deadlines also appear on your calendar." /> : null}

      <form onSubmit={onCapture} className="mb-5 flex gap-2">
        <div className="relative flex-1">
          <Plus className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground" />
          <Input
            ref={captureRef}
            value={capture}
            onChange={(e) => setCapture(e.target.value)}
            placeholder="Quick capture — e.g. Read chapter 4 !high #exam tomorrow"
            className="h-10 pl-9"
            aria-label="Quick capture a task"
            maxLength={300}
          />
        </div>
        <Button type="submit" disabled={!capture.trim() || actions.create.isPending}>
          Add
        </Button>
      </form>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {!embedded ? (
          <div role="tablist" aria-label="Task views" className="flex flex-wrap items-center gap-1">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                role="tab"
                aria-selected={view === v.id}
                onClick={() => setParam("view", v.id === "all" ? null : v.id)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] transition-colors",
                  view === v.id ? "bg-surface-2 font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {v.id === "inbox" ? <Inbox className="size-3.5" /> : null}
                {v.label}
                {v.id === "overdue" && counts.overdue ? <span className="rounded-full bg-danger/12 px-1.5 font-mono text-[11px] text-danger tabular">{counts.overdue}</span> : null}
                {v.id === "inbox" && counts.inbox ? <span className="font-mono text-[11px] text-subtle-foreground tabular">{counts.inbox}</span> : null}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-subtle-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter" className="h-8 w-36 pl-8 text-[13px]" aria-label="Filter tasks" />
          </div>
          {!embedded ? (
            <Select value={course} onValueChange={setCourse}>
              <SelectTrigger className="h-8 w-40 text-[13px]" aria-label="Course filter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All courses</SelectItem>
                <SelectItem value="none">No course</SelectItem>
                {ws.semesterCourses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          <Select value={priority} onValueChange={setPriority}>
            <SelectTrigger className="h-8 w-32 text-[13px]" aria-label="Priority filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Any priority</SelectItem>
              {TASK_PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {layout === "list" ? (
            <Select value={groupBy} onValueChange={(v) => setGroupBy(v as GroupBy)}>
              <SelectTrigger className="h-8 w-36 text-[13px]" aria-label="Group by">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date">By due date</SelectItem>
                <SelectItem value="course">By course</SelectItem>
                <SelectItem value="priority">By priority</SelectItem>
                <SelectItem value="status">By status</SelectItem>
              </SelectContent>
            </Select>
          ) : null}
          <div role="radiogroup" aria-label="Layout" className="flex h-8 items-center rounded-md border border-border bg-surface p-0.5">
            {(
              [
                ["list", List, "List"],
                ["board", Columns3, "Board"],
              ] as const
            ).map(([id, Icon, label]) => (
              <button
                key={id}
                role="radio"
                aria-checked={layout === id}
                aria-label={label}
                onClick={() => setParam("layout", id === "list" ? null : id)}
                className={cn("flex h-full items-center gap-1.5 rounded-[5px] px-2 text-[12px]", layout === id ? "bg-surface-2 font-medium" : "text-muted-foreground")}
              >
                <Icon className="size-3.5" /> <span className="max-sm:hidden">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {tasks.isPending ? (
        <Skeleton className="h-64" />
      ) : layout === "board" ? (
        <TaskBoard tasks={filtered} onOpen={setOpenId} today={today} now={now} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={view === "inbox" ? Inbox : ListChecks}
          title={view === "overdue" ? "Nothing overdue" : view === "inbox" ? "Inbox zero" : view === "today" ? "Nothing due today" : "No tasks here yet"}
          description={view === "inbox" ? "Captured tasks without a course or due date land here until you organise them." : "Use quick capture above. Add !high for priority, #tags, and 'today', 'tomorrow' or a date."}
        />
      ) : (
        <div className="grid gap-5">
          {groups.map((g) => (
            <section key={g.key} aria-label={typeof g.label === "string" ? g.label : g.key}>
              <h2 className={cn("mb-1.5 flex items-center gap-2 px-1 text-[12px] font-medium", g.key === "overdue" ? "text-danger" : "text-muted-foreground")}>
                {g.label} <span className="font-mono font-normal text-subtle-foreground tabular">{g.tasks.length}</span>
              </h2>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                {g.tasks.map((t) => (
                  <TaskRow key={t.id} task={t} course={t.course_id ? courseById.get(t.course_id) : undefined} today={today} nowMinutes={now} onOpen={setOpenId} showCourse={!embedded} />
                ))}
              </ul>
            </section>
          ))}
          {view === "all" ? (
            <label className="flex w-fit items-center gap-2 px-1 text-[12.5px] text-muted-foreground">
              <Switch checked={showDone} onCheckedChange={setShowDone} /> Show completed
            </label>
          ) : null}
        </div>
      )}

      <TaskSheet taskId={openId} onOpenChange={(o) => !o && setOpenId(null)} />
    </>
  );
}

/* ------------------------------------------------------------------ */

function TaskBoard({ tasks, onOpen, today, now }: { tasks: Task[]; onOpen: (id: string) => void; today: string; now: number }) {
  const actions = useTaskActions();
  const ws = useWorkspace();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor));
  const onDragEnd = (e: DragEndEvent) => {
    const task = tasks.find((t) => t.id === e.active.id);
    const status = e.over?.id as Task["status"] | undefined;
    if (task && status && task.status !== status) void actions.setStatus(task, status);
  };
  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="grid auto-cols-[minmax(240px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2 scrollbar-thin">
        {TASK_STATUSES.map((s) => (
          <BoardColumn key={s} status={s} tasks={tasks.filter((t) => t.status === s).sort((a, b) => (a.due_date ?? "9").localeCompare(b.due_date ?? "9"))} onOpen={onOpen} today={today} now={now} courseName={(id) => ws.courses.find((c) => c.id === id)} />
        ))}
      </div>
      <p className="mt-2 text-[11.5px] text-muted-foreground">Drag cards between columns to change their status. With a keyboard: focus a card, press Space, use the arrow keys, then Space again.</p>
    </DndContext>
  );
}

function BoardColumn({ status, tasks, onOpen, today, now, courseName }: { status: Task["status"]; tasks: Task[]; onOpen: (id: string) => void; today: string; now: number; courseName: (id: string) => ReturnType<typeof useWorkspace>["courses"][number] | undefined }) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section ref={setNodeRef} aria-label={STATUS_LABEL[status]} className={cn("flex min-h-48 flex-col rounded-lg border border-border bg-surface-2/50 p-2 transition-colors", isOver && "border-primary/40 bg-primary-soft")}>
      <h2 className="flex items-center justify-between px-1.5 pt-1 pb-2 text-[12px] font-medium text-muted-foreground">
        {STATUS_LABEL[status]} <span className="font-mono font-normal tabular">{tasks.length}</span>
      </h2>
      <ul className="grid gap-2">
        {tasks.map((t) => (
          <BoardCard key={t.id} task={t} onOpen={onOpen} today={today} now={now} course={t.course_id ? courseName(t.course_id) : undefined} />
        ))}
      </ul>
    </section>
  );
}

function BoardCard({ task, onOpen, today, now, course }: { task: Task; onOpen: (id: string) => void; today: string; now: number; course: ReturnType<typeof useWorkspace>["courses"][number] | undefined }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id });
  const overdue = isOverdue(task, today, now);
  return (
    <li>
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      {...attributes}
      {...listeners}
      aria-roledescription="Draggable task"
      onClick={() => onOpen(task.id)}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e);
        if (e.key === "Enter") onOpen(task.id);
      }}
      className={cn("grid cursor-grab gap-1.5 rounded-md border border-border bg-surface p-2.5 text-left shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing", isDragging && "z-10 shadow-lg")}
    >
      <p className={cn("text-[13px] leading-snug", isDone(task) && "text-subtle-foreground line-through")}>{task.title}</p>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted-foreground">
        {course ? (
          <span className="flex items-center gap-1.5">
            <CourseDot color={course.color} /> <span className="max-w-28 truncate">{course.name}</span>
          </span>
        ) : null}
        {task.due_date ? <span className={cn("tabular", overdue && "font-medium text-danger")}>{formatDate(task.due_date, { day: "numeric", month: "short" })}</span> : null}
        {task.priority === "urgent" || task.priority === "high" ? <span className={task.priority === "urgent" ? "text-danger" : "text-warning"}>{PRIORITY_LABEL[task.priority]}</span> : null}
      </div>
    </div>
    </li>
  );
}
