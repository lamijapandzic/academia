import type { AcademicGoal, GoalType } from "./types";

export const GOAL_TYPE_META: Record<GoalType, { label: string; unit: string; measured: "auto" | "manual" | "milestones"; description: string }> = {
  target_gpa: { label: "Target GPA", unit: "GPA", measured: "auto", description: "Measured from the semester's grade points." },
  target_course_grade: { label: "Target course grade", unit: "%", measured: "auto", description: "Measured from the course's current grade." },
  weekly_study_hours: { label: "Weekly study hours", unit: "h", measured: "manual", description: "Update as you go. Automatic tracking arrives with the Focus Room." },
  exam_preparation: { label: "Exam preparation", unit: "%", measured: "milestones", description: "Measured by completed milestones." },
  assignment_completion: { label: "Assignment completion", unit: "%", measured: "auto", description: "Share of tasks completed (in the course, or across the semester)." },
  skill_development: { label: "Skill development", unit: "%", measured: "milestones", description: "Measured by completed milestones." },
  course_mastery: { label: "Course mastery", unit: "%", measured: "milestones", description: "Measured by milestones for now; evidence-based mastery arrives with the Knowledge Map." },
  credit_completion: { label: "Credit completion", unit: "credits", measured: "auto", description: "Credits from courses you have passed." },
  custom: { label: "Custom goal", unit: "", measured: "manual", description: "Track any value yourself." },
};

export interface GoalContext {
  /** Course id → current or final percent. */
  coursePercent: (courseId: string) => number | null;
  /** Semester id (or null for all) → GPA. */
  gpa: (semesterId: string | null) => number | null;
  /** Course id / semester id → { done, total } tasks. */
  taskCounts: (scope: { courseId: string | null; semesterId: string | null }) => { done: number; total: number };
  /** Semester id (or null for all) → passed credits. */
  passedCredits: (semesterId: string | null) => number;
}

export interface GoalProgress {
  current: number | null;
  target: number | null;
  /** 0–100, null if it cannot be computed. */
  percent: number | null;
  source: "computed" | "manual" | "milestones";
  achieved: boolean;
}

const clamp = (v: number) => Math.max(0, Math.min(100, v));

export function goalProgress(goal: Pick<AcademicGoal, "type" | "target_value" | "manual_progress" | "milestones" | "course_id" | "semester_id">, ctx: GoalContext): GoalProgress {
  const meta = GOAL_TYPE_META[goal.type];
  const target = goal.target_value;
  const milestones = goal.milestones ?? [];
  const fromMilestones = (): GoalProgress => {
    if (!milestones.length) return { current: null, target: 100, percent: null, source: "milestones", achieved: false };
    const pct = (milestones.filter((m) => m.done).length / milestones.length) * 100;
    return { current: pct, target: 100, percent: pct, source: "milestones", achieved: pct >= 100 };
  };
  const ratio = (current: number | null, source: GoalProgress["source"]): GoalProgress => {
    if (current == null || target == null || target <= 0) return { current, target, percent: null, source, achieved: false };
    return { current, target, percent: clamp((current / target) * 100), source, achieved: current >= target };
  };

  switch (goal.type) {
    case "target_gpa":
      return ratio(ctx.gpa(goal.semester_id), "computed");
    case "target_course_grade":
      return ratio(goal.course_id ? ctx.coursePercent(goal.course_id) : null, "computed");
    case "assignment_completion": {
      const { done, total } = ctx.taskCounts({ courseId: goal.course_id, semesterId: goal.semester_id });
      const current = total ? (done / total) * 100 : null;
      return ratio(current, "computed");
    }
    case "credit_completion":
      return ratio(ctx.passedCredits(goal.semester_id), "computed");
    default:
      if (meta.measured === "milestones" || (goal.manual_progress == null && milestones.length)) return fromMilestones();
      return ratio(goal.manual_progress, "manual");
  }
}
