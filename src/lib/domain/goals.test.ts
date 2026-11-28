import { describe, expect, it } from "vitest";
import { goalProgress, type GoalContext } from "./goals";

const ctx: GoalContext = {
  coursePercent: (id) => (id === "c" ? 72 : null),
  gpa: () => 3.2,
  taskCounts: () => ({ done: 3, total: 4 }),
  passedCredits: () => 24,
};
const base = { target_value: null, manual_progress: null, milestones: [], course_id: null, semester_id: null };

describe("goalProgress", () => {
  it("measures automatic goals", () => {
    expect(goalProgress({ ...base, type: "target_gpa", target_value: 3.5 }, ctx)).toMatchObject({ current: 3.2, source: "computed", achieved: false });
    expect(goalProgress({ ...base, type: "target_course_grade", target_value: 70, course_id: "c" }, ctx)).toMatchObject({ percent: 100, achieved: true });
    expect(goalProgress({ ...base, type: "assignment_completion", target_value: 100 }, ctx).percent).toBe(75);
    expect(goalProgress({ ...base, type: "credit_completion", target_value: 30 }, ctx).percent).toBe(80);
  });

  it("uses milestones or manual values otherwise", () => {
    const m = goalProgress({ ...base, type: "exam_preparation", milestones: [{ id: "1", title: "a", done: true }, { id: "2", title: "b", done: false }] }, ctx);
    expect(m).toMatchObject({ percent: 50, source: "milestones" });
    expect(goalProgress({ ...base, type: "weekly_study_hours", target_value: 10, manual_progress: 4 }, ctx)).toMatchObject({ percent: 40, source: "manual" });
    expect(goalProgress({ ...base, type: "custom" }, ctx).percent).toBeNull();
  });
});
