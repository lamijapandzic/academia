import { describe, expect, it } from "vitest";
import { upcomingDeadlines, upcomingExams } from "./upcoming";
import type { Assessment, Course, Task } from "./types";

const ts = "2026-01-01T00:00:00.000Z";
const course: Course = { id: "c", user_id: "u", semester_id: "s", name: "Physics", code: null, description: null, credits: 6, credit_unit: "ECTS", color: "sage", category: null, tags: [], room: null, learning_objectives: [], prerequisites: [], textbooks: [], target_grade: null, is_archived: false, position: 0, catalog_university: null, catalog_code: null, catalog_source_url: null, syllabus_version: null, section: null, enrollment_status: "in_progress", official_grade: null,  created_at: ts, updated_at: ts };
const a = (id: string, kind: Assessment["kind"], due: string | null, extra: Partial<Assessment> = {}): Assessment => ({
  id, user_id: "u", course_id: "c", category_id: "k", name: id, kind, max_points: 100, earned_points: null, status: "pending", due_date: due, due_time: null, min_required_percent: null, location: null, notes: null, position: 0, replaces_assessment_id: null, created_at: ts, updated_at: ts, ...extra,
});
const t = (id: string, due: string | null, extra: Partial<Task> = {}): Task => ({
  id, user_id: "u", course_id: "c", assessment_id: null, title: id, description: null, status: "not_started", priority: "medium", due_date: due, due_time: null, estimated_minutes: null, actual_minutes: null, tags: [], progress: null, submission_url: null, recurrence: "none", completed_at: null, position: 0, created_at: ts, updated_at: ts, ...extra,
});
const today = "2026-11-28";

describe("upcoming", () => {
  it("lists pending exams from today on", () => {
    const exams = upcomingExams([a("final", "exam", "2026-12-02"), a("old", "midterm", "2026-11-01"), a("graded", "quiz", "2026-12-01", { status: "graded", earned_points: 5 }), a("hw", "assignment", "2026-11-30")], [course], today);
    expect(exams.map((e) => [e.assessment.id, e.days])).toEqual([["final", 4]]);
  });

  it("merges tasks and assessments without duplicating linked ones", () => {
    const list = upcomingDeadlines(
      [t("late", "2026-11-26"), t("linked", "2026-11-30", { assessment_id: "hw" }), t("done", "2026-11-29", { status: "completed" }), t("far", "2027-02-01")],
      [a("hw", "assignment", "2026-11-30"), a("essay", "assignment", "2026-12-05")],
      [course],
      today,
      600,
    );
    expect(list.map((d) => d.id)).toEqual(["late", "linked", "essay"]);
    expect(list[0]!.overdue).toBe(true);
  });
});
