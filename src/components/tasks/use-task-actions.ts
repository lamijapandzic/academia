"use client";

import { toast } from "sonner";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { useRepository } from "@/lib/data/provider";
import { useQueryClient } from "@tanstack/react-query";
import { entityKey, errorMessage } from "@/lib/data/hooks";
import { isDone, nextDueDate } from "@/lib/domain/tasks";
import type { Task, TaskStatus } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";

/** Shared task actions, including recurrence: completing a recurring task schedules the next one. */
export function useTaskActions() {
  const repo = useRepository();
  const qc = useQueryClient();
  const tasks = useTaskMutations();
  const subtasks = useEntities("subtasks");

  const setStatus = async (task: Task, status: TaskStatus) => {
    const completing = !isDone(task) && (status === "completed" || status === "submitted");
    tasks.update.mutate({ id: task.id, patch: { status, completed_at: completing ? new Date().toISOString() : isDone({ status }) ? task.completed_at : null } });
    if (completing && task.recurrence !== "none") {
      const next = nextDueDate(task.due_date, task.recurrence);
      try {
        const created = await repo.create("tasks", {
          title: task.title,
          description: task.description,
          course_id: task.course_id,
          assessment_id: null,
          priority: task.priority,
          due_date: next,
          due_time: task.due_time,
          estimated_minutes: task.estimated_minutes,
          tags: task.tags,
          recurrence: task.recurrence,
        });
        const steps = (subtasks.data ?? []).filter((s) => s.task_id === task.id);
        if (steps.length) await repo.createMany("subtasks", steps.map((s) => ({ task_id: created.id, title: s.title, position: s.position })));
        await qc.invalidateQueries({ queryKey: ["entity"] });
        toast.success(next ? `Next "${task.title}" scheduled for ${formatDate(next, { weekday: "short", day: "numeric", month: "short" })}` : `Next "${task.title}" created`);
      } catch (err) {
        toast.error(errorMessage(err));
      }
    }
  };

  const toggleDone = (task: Task) => setStatus(task, isDone(task) ? "not_started" : "completed");

  return { ...tasks, setStatus, toggleDone };
}

export function useTaskMutations() {
  return useEntityMutations("tasks", { removed: "Task deleted" });
}

export { entityKey };
