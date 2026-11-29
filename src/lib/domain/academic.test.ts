import { describe, expect, it } from "vitest";
import type { Course, CourseSchedule, Semester } from "./types";
import {
  classesOn,
  creditSummary,
  nextClass,
  pickCurrentSemester,
  scheduleConflicts,
  semesterProgress,
  suggestSemesterName,
  weeklyLoad,
} from "./academic";

const ts = "2026-01-01T00:00:00.000Z";

function semester(id: string, start: string, end: string, extra: Partial<Semester> = {}): Semester {
  return { id, user_id: "u", academic_year_id: null, name: id, start_date: start, end_date: end, target_gpa: null, notes: null, is_archived: false, created_at: ts, updated_at: ts, ...extra };
}

function course(id: string, extra: Partial<Course> = {}): Course {
  return {
    id, user_id: "u", semester_id: "s", name: id, code: null, description: null, credits: 6, credit_unit: "ECTS", color: "sage",
    category: null, tags: [], room: null, learning_objectives: [], prerequisites: [], textbooks: [], target_grade: null,
    is_archived: false, position: 0, catalog_university: null, catalog_code: null, catalog_source_url: null, syllabus_version: null, section: null, enrollment_status: "in_progress", official_grade: null,  created_at: ts, updated_at: ts, ...extra,
  };
}

function session(id: string, courseId: string, weekday: number, start: string, end: string): CourseSchedule {
  return { id, user_id: "u", course_id: courseId, kind: "lecture", weekday, start_time: start, end_time: end, location: null, created_at: ts, updated_at: ts };
}

describe("semesterProgress", () => {
  const s = semester("w", "2026-10-05", "2027-01-31"); // 119 days, 17 weeks

  it("reports upcoming semesters", () => {
    const p = semesterProgress(s, "2026-10-01");
    expect(p.status).toBe("upcoming");
    expect(p.daysUntilStart).toBe(4);
    expect(p.percent).toBe(0);
    expect(p.week).toBeNull();
  });

  it("counts the first day as week 1", () => {
    const p = semesterProgress(s, "2026-10-05");
    expect(p).toMatchObject({ status: "active", week: 1, daysElapsed: 1, totalDays: 119, totalWeeks: 17 });
  });

  it("advances the week every seven days", () => {
    expect(semesterProgress(s, "2026-10-11").week).toBe(1);
    expect(semesterProgress(s, "2026-10-12").week).toBe(2);
  });

  it("treats the end date as inclusive", () => {
    const last = semesterProgress(s, "2027-01-31");
    expect(last.status).toBe("active");
    expect(last.percent).toBe(100);
    expect(last.daysRemaining).toBe(0);
    expect(semesterProgress(s, "2027-02-01").status).toBe("ended");
  });
});

describe("pickCurrentSemester", () => {
  const past = semester("past", "2026-02-01", "2026-06-30");
  const now = semester("now", "2026-10-01", "2027-01-31");
  const next = semester("next", "2027-03-01", "2027-07-15");
  const archived = semester("archived", "2026-10-01", "2027-01-31", { is_archived: true });

  it("prefers the explicit choice", () => {
    expect(pickCurrentSemester([past, now, next], "next", "2026-11-01")?.id).toBe("next");
  });

  it("ignores an archived or missing preference", () => {
    expect(pickCurrentSemester([archived, now], "archived", "2026-11-01")?.id).toBe("now");
    expect(pickCurrentSemester([now], "deleted", "2026-11-01")?.id).toBe("now");
  });

  it("falls back to upcoming, then most recent", () => {
    expect(pickCurrentSemester([past, next], null, "2026-08-01")?.id).toBe("next");
    expect(pickCurrentSemester([past], null, "2026-08-01")?.id).toBe("past");
    expect(pickCurrentSemester([], null, "2026-08-01")).toBeNull();
  });
});

describe("timetable", () => {
  const physics = course("physics");
  const calculus = course("calculus");
  const old = course("old", { is_archived: true });
  const schedules = [
    session("a", "physics", 1, "09:00", "10:30"),
    session("b", "calculus", 1, "11:00", "12:30"),
    session("c", "physics", 3, "14:00", "15:30"),
    session("d", "old", 1, "08:00", "09:00"),
  ];
  const courses = [physics, calculus, old];

  it("lists a day's classes in order and skips archived courses", () => {
    const monday = classesOn("2026-11-30", 1, schedules, courses);
    expect(monday.map((c) => c.schedule.id)).toEqual(["a", "b"]);
  });

  it("returns nothing outside the semester", () => {
    const sem = semester("s", "2026-12-01", "2027-01-31");
    expect(classesOn("2026-11-30", 1, schedules, courses, sem)).toEqual([]);
  });

  it("finds the next class later today", () => {
    const n = nextClass({ date: "2026-11-30", weekday: 1, minutes: 10 * 60 + 45 }, schedules, courses);
    expect(n?.schedule.id).toBe("b");
    expect(n?.minutesUntilStart).toBe(15);
    expect(n?.inProgress).toBe(false);
  });

  it("reports a class in progress", () => {
    const n = nextClass({ date: "2026-11-30", weekday: 1, minutes: 9 * 60 + 15 }, schedules, courses);
    expect(n?.schedule.id).toBe("a");
    expect(n?.inProgress).toBe(true);
  });

  it("looks ahead to later days and wraps the week", () => {
    const afterMonday = nextClass({ date: "2026-11-30", weekday: 1, minutes: 13 * 60 }, schedules, courses);
    expect(afterMonday?.schedule.id).toBe("c");
    expect(afterMonday?.minutesUntilStart).toBe(2 * 1440 + 14 * 60 - 13 * 60);
    const friday = nextClass({ date: "2026-12-04", weekday: 5, minutes: 0 }, schedules, courses);
    expect(friday?.schedule.id).toBe("a");
    expect(friday?.date).toBe("2026-12-07");
  });

  it("returns null with no sessions", () => {
    expect(nextClass({ date: "2026-11-30", weekday: 1, minutes: 0 }, [], courses)).toBeNull();
  });

  it("sums weekly load per weekday", () => {
    expect(weeklyLoad(schedules, courses)).toEqual([180, 0, 90, 0, 0, 0, 0]);
  });
});

describe("scheduleConflicts", () => {
  it("detects overlaps but not touching sessions", () => {
    const list = [
      session("a", "x", 1, "09:00", "10:30"),
      session("b", "y", 1, "10:00", "11:00"),
      session("c", "z", 1, "11:00", "12:00"),
      session("d", "z", 2, "10:00", "11:00"),
    ];
    const conflicts = scheduleConflicts(list);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]).toMatchObject({ overlapMinutes: 30 });
    expect([conflicts[0]!.a.id, conflicts[0]!.b.id]).toEqual(["a", "b"]);
  });

  it("detects a session nested inside a longer one", () => {
    const list = [session("long", "x", 4, "08:00", "12:00"), session("short", "y", 4, "09:00", "09:30"), session("later", "y", 4, "10:00", "11:00")];
    expect(scheduleConflicts(list)).toHaveLength(2);
  });
});

describe("creditSummary", () => {
  it("separates units and counts courses without credits", () => {
    const summary = creditSummary([
      course("a", { credits: 6 }),
      course("b", { credits: 4.5 }),
      course("c", { credits: 3, credit_unit: "credits" }),
      course("d", { credits: null }),
      course("e", { credits: 10, is_archived: true }),
    ]);
    expect(summary).toEqual({ ects: 10.5, credits: 3, courseCount: 4, unweightedCount: 1 });
  });
});

describe("suggestSemesterName", () => {
  it.each([
    ["2026-10-01", "Winter 2026/27"],
    ["2027-01-10", "Winter 2026/27"],
    ["2027-03-01", "Summer 2027"],
  ])("%s → %s", (date, name) => expect(suggestSemesterName(date)).toBe(name));
});
