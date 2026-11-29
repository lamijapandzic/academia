import { describe, expect, it } from "vitest";
import { blockers, dueLabel, TASK_TEMPLATES, groupTasks, isOverdue, nextDueDate, parseQuickCapture, taskProgress, wouldCreateCycle } from "./tasks";
import type { Task } from "./types";

const ts = "2026-01-01T00:00:00.000Z";
const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id, user_id: "u", course_id: null, assessment_id: null, title: id, description: null, status: "not_started", priority: "medium",
  due_date: null, due_time: null, estimated_minutes: null, actual_minutes: null, tags: [], progress: null, submission_url: null,
  recurrence: "none", completed_at: null, position: 0, created_at: ts, updated_at: ts, ...extra,
});

describe("tasks", () => {
  const today = "2026-11-28";

  it("detects overdue tasks, including earlier today", () => {
    expect(isOverdue(task("a", { due_date: "2026-11-27" }), today)).toBe(true);
    expect(isOverdue(task("a", { due_date: today, due_time: "09:00" }), today, 10 * 60)).toBe(true);
    expect(isOverdue(task("a", { due_date: today, due_time: "23:59" }), today, 10 * 60)).toBe(false);
    expect(isOverdue(task("a", { due_date: "2026-11-27", status: "submitted" }), today)).toBe(false);
  });

  it("groups and orders tasks", () => {
    const groups = groupTasks(
      [
        task("later", { due_date: "2026-12-20" }),
        task("low", { due_date: "2026-11-29", priority: "low" }),
        task("urgent", { due_date: "2026-11-29", priority: "urgent" }),
        task("late", { due_date: "2026-11-20" }),
        task("none"),
        task("done", { status: "completed", due_date: "2026-11-20" }),
        task("week", { due_date: "2026-12-05" }),
      ],
      today,
    );
    expect(groups.map((g) => g.group)).toEqual(["overdue", "tomorrow", "this_week", "later", "no_date", "done"]);
    expect(groups[1]!.tasks.map((t) => t.id)).toEqual(["urgent", "low"]);
  });

  it("derives progress from manual value, subtasks or status", () => {
    expect(taskProgress(task("a", { progress: 40 }), [{ done: true }])).toBe(40);
    expect(taskProgress(task("a"), [{ done: true }, { done: false }, { done: false }])).toBe(33);
    expect(taskProgress(task("a", { status: "submitted" }), [])).toBe(100);
    expect(taskProgress(task("a"), [])).toBe(0);
  });

  it("computes the next date for recurring tasks", () => {
    expect(nextDueDate("2026-11-28", "weekly")).toBe("2026-12-05");
    expect(nextDueDate("2027-01-31", "monthly")).toBe("2027-02-28");
    expect(nextDueDate("2026-11-28", "none")).toBeNull();
    expect(nextDueDate(null, "daily")).toBeNull();
  });

  it("reports unfinished blockers and prevents cycles", () => {
    const deps = [
      { id: "1", user_id: "u", task_id: "b", depends_on_task_id: "a", created_at: ts, updated_at: ts },
      { id: "2", user_id: "u", task_id: "c", depends_on_task_id: "b", created_at: ts, updated_at: ts },
    ];
    expect(blockers("b", deps, [task("a"), task("b")]).map((t) => t.id)).toEqual(["a"]);
    expect(blockers("b", deps, [task("a", { status: "completed" }), task("b")])).toEqual([]);
    expect(wouldCreateCycle(deps, "a", "c")).toBe(true);
    expect(wouldCreateCycle(deps, "a", "a")).toBe(true);
    expect(wouldCreateCycle(deps, "c", "a")).toBe(false);
  });

  it("parses quick capture", () => {
    expect(parseQuickCapture("Read chapter 4 !high #physics #exam tomorrow", today)).toEqual({
      title: "Read chapter 4",
      priority: "high",
      tags: ["physics", "exam"],
      due_date: "2026-11-29",
    });
    expect(parseQuickCapture("Email #prof 2026-12-01", today)).toMatchObject({ title: "Email", due_date: "2026-12-01", priority: null });
  });
});

describe("dueLabel", () => {
  const today = "2026-11-28";
  it("describes deadlines", () => {
    expect(dueLabel(task("a", { due_date: "2026-11-29", due_time: "23:59" }), today)).toEqual({ text: "Due tomorrow 23:59", tone: "warning" });
    expect(dueLabel(task("a", { due_date: "2026-11-25" }), today)).toEqual({ text: "3 days overdue", tone: "danger" });
    expect(dueLabel(task("a", { due_date: "2026-12-02" }), today)?.text).toBe("Due in 4 days");
    expect(dueLabel(task("a"), today)).toBeNull();
  });
  it("ships the research-paper breakdown from the spec", () => {
    expect(TASK_TEMPLATES.find((t) => t.id === "research_paper")?.steps).toHaveLength(8);
  });
});
