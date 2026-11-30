import { describe, expect, it } from "vitest";
import { deriveNotifications, examReadiness, focusedSeconds, minutesPerDay, minutesPerWeek, nextPhase, revisionPlan, streak } from "./productivity";

describe("focus timer", () => {
  it("cycles pomodoro phases with a long break every fourth round", () => {
    expect(nextPhase("focus", 1)).toBe("short_break");
    expect(nextPhase("focus", 4)).toBe("long_break");
    expect(nextPhase("short_break", 1)).toBe("focus");
  });
  it("excludes paused time", () => {
    expect(focusedSeconds(0, 600_000, [{ start: 100_000, end: 160_000 }, { start: 500_000, end: null }])).toBe(440);
  });
});

describe("study analytics", () => {
  const sessions = [
    { started_at: "2026-12-07T08:00:00", focus_minutes: 50, course_id: "a" },
    { started_at: "2026-12-07T15:00:00", focus_minutes: 25, course_id: "b" },
    { started_at: "2026-12-06T10:00:00", focus_minutes: 30, course_id: "a" },
    { started_at: "2026-11-20T10:00:00", focus_minutes: 60, course_id: "a" },
  ];
  it("sums minutes per local day and per ISO week", () => {
    expect(minutesPerDay(sessions, "2026-12-07", 3)).toEqual([
      { date: "2026-12-05", minutes: 0 },
      { date: "2026-12-06", minutes: 30 },
      { date: "2026-12-07", minutes: 75 },
    ]);
    expect(minutesPerWeek(sessions, "2026-12-07", 2)).toEqual([
      { week: "2026-11-30", minutes: 30 },
      { week: "2026-12-07", minutes: 75 },
    ]);
  });
  it("counts streaks ending today or yesterday", () => {
    expect(streak(minutesPerDay(sessions, "2026-12-07", 7))).toBe(2);
    expect(streak(minutesPerDay(sessions, "2026-12-08", 7))).toBe(2);
    expect(streak(minutesPerDay(sessions, "2026-12-09", 7))).toBe(0);
  });
});

describe("exam readiness", () => {
  const base = { daysLeft: 5, studiedMinutes: 180, targetMinutes: 360, plannedMinutes: 60, mastery: 0.8, practice: 0.7, dueCards: 4, openMistakes: 1 };
  it("weights preparation, mastery and practice, and explains each factor", () => {
    const r = examReadiness(base);
    expect(r.score).toBeCloseTo(0.35 * 0.5 + 0.35 * 0.8 + 0.3 * 0.7, 5);
    expect(r.label).toBe("getting there");
    expect(r.factors.map((f) => f.value)).toEqual(["3 of 6 h", "80%", "70%"]);
    expect(r.advice).toEqual(["Plan 2 more hours before the exam.", "Review 4 due flashcards.", "Go through 1 open mistake in your journal."]);
  });
  it("says when there isn't enough evidence", () => {
    expect(examReadiness({ ...base, mastery: null, practice: null }).label).toBe("not enough data");
    expect(examReadiness({ ...base, studiedMinutes: 360, mastery: 0.95, practice: 0.9 }).label).toBe("well prepared");
  });
});

describe("revision plan", () => {
  it("covers weakest concepts first, revisits them, and ends with a mock exam", () => {
    const plan = revisionPlan("2026-12-07", "2026-12-11", [
      { name: "Energy", mastery: 0.9 },
      { name: "Momentum", mastery: 0.3 },
      { name: "Vectors", mastery: null },
    ]);
    expect(plan.map((p) => p.date)).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]);
    expect(plan[0]!.focus[0]).toBe("Vectors");
    expect(plan[plan.length - 1]!.focus[0]).toMatch(/Mock exam/);
    expect(revisionPlan("2026-12-07", "2026-12-07", [])).toEqual([]);
  });
});

describe("notifications", () => {
  it("derives deadline, overdue, exam, review and plan notifications with stable keys", () => {
    const n = deriveNotifications({
      today: "2026-12-07",
      tasks: [
        { id: "t1", title: "Essay", due_date: "2026-12-08", done: false },
        { id: "t2", title: "Lab", due_date: "2026-12-05", done: false },
        { id: "t3", title: "Done", due_date: "2026-12-07", done: true },
        { id: "t4", title: "Later", due_date: "2026-12-20", done: false },
      ],
      exams: [{ id: "e1", name: "Midterm", course: "Physics", course_id: "c1", due_date: "2026-12-09" }],
      dueCards: 3,
      attendanceWarnings: [],
      plannedToday: 2,
    });
    expect(n.map((x) => x.dedupe_key)).toEqual(["deadline:t1:2026-12-08", "overdue:t2:2026-12-05", "exam:e1:2026-12-09:3d", "review:2026-12-07", "plan:2026-12-07"]);
    expect(n.every((x) => x.href.startsWith("/"))).toBe(true);
  });
});
