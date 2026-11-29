"use client";

import * as React from "react";
import { Flag, GitBranch, Link2, ListChecks, Repeat } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { CourseDot } from "@/components/academic/course-dot";
import { useEntities } from "@/lib/data/hooks";
import { blockers, dueLabel, isDone, taskProgress } from "@/lib/domain/tasks";
import type { Course, Task } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { PRIORITY_LABEL } from "./task-labels";
import { useTaskActions } from "./use-task-actions";

export const PRIORITY_TONE: Record<Task["priority"], string> = {
  urgent: "text-danger",
  high: "text-warning",
  medium: "text-muted-foreground",
  low: "text-subtle-foreground",
};

export function TaskRow({
  task,
  course,
  today,
  nowMinutes,
  onOpen,
  showCourse = true,
}: {
  task: Task;
  course: Course | undefined;
  today: string;
  nowMinutes: number;
  onOpen: (id: string) => void;
  showCourse?: boolean;
}) {
  const actions = useTaskActions();
  const subtasks = useEntities("subtasks");
  const deps = useEntities("task_dependencies");
  const tasks = useEntities("tasks");
  const steps = (subtasks.data ?? []).filter((s) => s.task_id === task.id);
  const blocked = blockers(task.id, deps.data ?? [], tasks.data ?? []).length > 0;
  const due = dueLabel(task, today, nowMinutes, (d) => formatDate(d, { weekday: "short", day: "numeric", month: "short" }));
  const done = isDone(task);
  const progress = taskProgress(task, steps);

  return (
    <li className="group relative flex items-start gap-3 px-4 py-2.5 transition-colors hover:bg-surface-hover">
      <Checkbox
        checked={done}
        onCheckedChange={() => void actions.toggleDone(task)}
        aria-label={done ? `Mark "${task.title}" as not done` : `Mark "${task.title}" as done`}
        className="relative z-[1] mt-0.5 size-[18px] rounded-full"
      />
      <button type="button" onClick={() => onOpen(task.id)} className="min-w-0 flex-1 text-left after:absolute after:inset-0">
        <p className={cn("truncate text-[13.5px]", done && "text-subtle-foreground line-through")}>{task.title}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-muted-foreground">
          {showCourse && course ? (
            <span className="flex items-center gap-1.5">
              <CourseDot color={course.color} /> {course.name}
            </span>
          ) : null}
          {due ? <span className={cn(due.tone === "danger" && "font-medium text-danger", due.tone === "warning" && "text-warning")}>{due.text}</span> : null}
          {steps.length ? (
            <span className="flex items-center gap-1 tabular">
              <ListChecks className="size-3" /> {steps.filter((s) => s.done).length}/{steps.length}
            </span>
          ) : null}
          {!done && progress > 0 && !steps.length ? <span className="tabular">{progress}%</span> : null}
          {blocked && !done ? (
            <span className="flex items-center gap-1 text-warning">
              <GitBranch className="size-3" /> Blocked
            </span>
          ) : null}
          {task.recurrence !== "none" ? (
            <span className="flex items-center gap-1">
              <Repeat className="size-3" /> {task.recurrence}
            </span>
          ) : null}
          {task.submission_url ? <Link2 className="size-3" aria-label="Has submission link" /> : null}
          {task.status === "submitted" ? <span className="text-success">Submitted</span> : task.status === "waiting" ? <span>Waiting</span> : task.status === "in_progress" ? <span>In progress</span> : null}
          {task.tags.map((t) => (
            <span key={t}>#{t}</span>
          ))}
        </div>
      </button>
      {task.priority !== "medium" && !done ? (
        <span className={cn("mt-0.5 flex shrink-0 items-center gap-1 text-[11.5px]", PRIORITY_TONE[task.priority])}>
          <Flag className="size-3" /> {PRIORITY_LABEL[task.priority]}
        </span>
      ) : null}
    </li>
  );
}
