import type { ISODate, Recurrence, Subtask, Task, TaskDependency, TaskPriority } from "./types";
import { addDays, addMonths, daysBetween } from "./time";

export const DONE_STATUSES = new Set<Task["status"]>(["completed", "submitted"]);

export function isDone(task: Pick<Task, "status">): boolean {
  return DONE_STATUSES.has(task.status);
}

export function isOverdue(task: Pick<Task, "status" | "due_date" | "due_time">, today: ISODate, nowMinutes?: number): boolean {
  if (isDone(task) || !task.due_date) return false;
  if (task.due_date < today) return true;
  if (task.due_date === today && task.due_time && nowMinutes != null) {
    const [h, m] = task.due_time.split(":").map(Number);
    return (h ?? 0) * 60 + (m ?? 0) < nowMinutes;
  }
  return false;
}

/**
 * Completion percentage: an explicit manual value wins, then subtasks, then
 * status (done = 100, in progress = undefined → 0).
 */
export function taskProgress(task: Pick<Task, "status" | "progress">, subtasks: Pick<Subtask, "done">[]): number {
  if (isDone(task)) return 100;
  if (task.progress != null) return Math.max(0, Math.min(100, task.progress));
  if (subtasks.length) return Math.round((subtasks.filter((s) => s.done).length / subtasks.length) * 100);
  return 0;
}

export type TaskGroup = "overdue" | "today" | "tomorrow" | "this_week" | "later" | "no_date" | "done";

export const TASK_GROUP_LABEL: Record<TaskGroup, string> = {
  overdue: "Overdue",
  today: "Today",
  tomorrow: "Tomorrow",
  this_week: "Next 7 days",
  later: "Later",
  no_date: "No due date",
  done: "Completed",
};

export function taskGroup(task: Pick<Task, "status" | "due_date" | "due_time">, today: ISODate, nowMinutes?: number): TaskGroup {
  if (isDone(task)) return "done";
  if (!task.due_date) return "no_date";
  if (isOverdue(task, today, nowMinutes)) return "overdue";
  const d = daysBetween(today, task.due_date);
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d <= 7) return "this_week";
  return "later";
}

const PRIORITY_RANK: Record<TaskPriority, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** Default ordering: due date (soonest first, undated last), then priority, then manual position. */
export function compareTasks(a: Task, b: Task): number {
  const ad = a.due_date ?? "9999-12-31";
  const bd = b.due_date ?? "9999-12-31";
  return (
    ad.localeCompare(bd) ||
    (a.due_time ?? "99:99").localeCompare(b.due_time ?? "99:99") ||
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    a.position - b.position ||
    a.created_at.localeCompare(b.created_at)
  );
}

export function groupTasks(tasks: Task[], today: ISODate, nowMinutes?: number): { group: TaskGroup; tasks: Task[] }[] {
  const order: TaskGroup[] = ["overdue", "today", "tomorrow", "this_week", "later", "no_date", "done"];
  const map = new Map<TaskGroup, Task[]>(order.map((g) => [g, []]));
  for (const t of tasks) map.get(taskGroup(t, today, nowMinutes))!.push(t);
  return order
    .map((group) => ({
      group,
      tasks: map.get(group)!.sort(group === "done" ? (a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? "") : compareTasks),
    }))
    .filter((g) => g.tasks.length > 0);
}

/** Next due date for a recurring task, or null. */
export function nextDueDate(due: ISODate | null, recurrence: Recurrence): ISODate | null {
  if (!due || recurrence === "none") return null;
  if (recurrence === "daily") return addDays(due, 1);
  if (recurrence === "weekly") return addDays(due, 7);
  return addMonths(due, 1);
}

/** Unfinished tasks that `taskId` depends on. */
export function blockers(taskId: string, deps: TaskDependency[], tasks: Task[]): Task[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return deps
    .filter((d) => d.task_id === taskId)
    .map((d) => byId.get(d.depends_on_task_id))
    .filter((t): t is Task => Boolean(t) && !isDone(t!));
}

/** True if adding "task depends on dependsOn" would create a cycle (or a self-dependency). */
export function wouldCreateCycle(deps: Pick<TaskDependency, "task_id" | "depends_on_task_id">[], taskId: string, dependsOn: string): boolean {
  if (taskId === dependsOn) return true;
  const edges = new Map<string, string[]>();
  for (const d of deps) edges.set(d.task_id, [...(edges.get(d.task_id) ?? []), d.depends_on_task_id]);
  // A cycle exists if `dependsOn` can already reach `taskId`.
  const stack = [dependsOn];
  const seen = new Set<string>();
  while (stack.length) {
    const n = stack.pop()!;
    if (n === taskId) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    stack.push(...(edges.get(n) ?? []));
  }
  return false;
}

/** Parses quick-capture text: "Read chapter 4 !high #physics tomorrow". Tokens are optional. */
export function parseQuickCapture(
  input: string,
  today: ISODate,
): { title: string; priority: TaskPriority | null; tags: string[]; due_date: ISODate | null } {
  let priority: TaskPriority | null = null;
  let due: ISODate | null = null;
  const tags: string[] = [];
  const words = input.trim().split(/\s+/).filter(Boolean);
  const rest: string[] = [];
  for (const w of words) {
    const lw = w.toLowerCase();
    if (/^!(low|medium|high|urgent)$/.test(lw)) priority = lw.slice(1) as TaskPriority;
    else if (/^#[\p{L}\p{N}_-]{1,40}$/u.test(w)) tags.push(w.slice(1));
    else if (lw === "today") due = today;
    else if (lw === "tomorrow") due = addDays(today, 1);
    else if (/^\d{4}-\d{2}-\d{2}$/.test(lw)) due = lw;
    else rest.push(w);
  }
  return { title: rest.join(" ").slice(0, 200), priority, tags: [...new Set(tags)], due_date: due };
}

/** Human countdown for a due date, e.g. "Due tomorrow 23:59", "2 days overdue". */
export function dueLabel(
  task: Pick<Task, "status" | "due_date" | "due_time">,
  today: ISODate,
  nowMinutes?: number,
  fmt: (date: ISODate) => string = (d) => d,
): { text: string; tone: "danger" | "warning" | "muted" } | null {
  if (!task.due_date) return null;
  const time = task.due_time ? ` ${task.due_time}` : "";
  const d = daysBetween(today, task.due_date);
  if (isDone(task)) return { text: d === 0 ? `Due today${time}` : `Due ${fmt(task.due_date)}`, tone: "muted" };
  if (isOverdue(task, today, nowMinutes)) {
    if (d === 0) return { text: `Overdue since${time}`, tone: "danger" };
    return { text: `${-d} day${d === -1 ? "" : "s"} overdue`, tone: "danger" };
  }
  if (d === 0) return { text: `Due today${time}`, tone: "warning" };
  if (d === 1) return { text: `Due tomorrow${time}`, tone: "warning" };
  if (d <= 7) return { text: `Due in ${d} days`, tone: "muted" };
  return { text: `Due ${fmt(task.due_date)}`, tone: "muted" };
}

/**
 * Step templates for breaking down large assignments. These are fixed,
 * editable checklists — not AI output. AI-assisted breakdown arrives in Phase 4.
 */
export const TASK_TEMPLATES: { id: string; label: string; steps: string[] }[] = [
  { id: "research_paper", label: "Research paper", steps: ["Topic selection", "Literature review", "Research question", "Outline", "First draft", "Citation review", "Final proofreading", "Submission"] },
  { id: "lab_report", label: "Lab report", steps: ["Re-read the lab handout", "Organise raw data", "Analysis and calculations", "Figures and tables", "Write methods and results", "Discussion and conclusion", "Check units and significant figures", "Submit"] },
  { id: "presentation", label: "Presentation", steps: ["Define the key message", "Research and gather sources", "Outline the slides", "Build the slides", "Rehearse with a timer", "Prepare for questions"] },
  { id: "exam_prep", label: "Exam preparation", steps: ["List the topics covered", "Review lecture notes", "Redo past mistakes", "Practise past papers", "Make a formula / summary sheet", "Final review the day before"] },
  { id: "problem_set", label: "Problem set", steps: ["Read all problems", "Solve the straightforward ones", "Attempt the hard ones", "Check answers and units", "Write up neatly", "Submit"] },
];
