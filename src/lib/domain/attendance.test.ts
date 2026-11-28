import { describe, expect, it } from "vitest";
import { attendanceStats, expectedSessions } from "./attendance";
import type { AttendanceRecord, CourseSchedule } from "./types";

const ts = "2026-01-01T00:00:00.000Z";
const lecture: CourseSchedule = { id: "l", user_id: "u", course_id: "c", kind: "lecture", weekday: 1, start_time: "09:00", end_time: "10:00", location: null, created_at: ts, updated_at: ts };
const lab: CourseSchedule = { ...lecture, id: "b", kind: "lab", weekday: 3 };
const sem = { start_date: "2026-10-01", end_date: "2026-12-31" };
const rec = (date: string, status: AttendanceRecord["status"], extra: Partial<AttendanceRecord> = {}): AttendanceRecord => ({
  id: date + status, user_id: "u", course_id: "c", schedule_id: "l", session_date: date, kind: "lecture", status, note: null, created_at: ts, updated_at: ts, ...extra,
});

describe("expectedSessions", () => {
  it("lists weekly sessions in the semester up to a date", () => {
    expect(expectedSessions([lecture], sem, "2026-10-19").map((s) => s.date)).toEqual(["2026-10-05", "2026-10-12", "2026-10-19"]);
    expect(expectedSessions([lecture], sem, "2027-06-01")).toHaveLength(13);
    expect(expectedSessions([lecture, lab], sem, "2026-10-08", ["lab"]).map((s) => s.date)).toEqual(["2026-10-07"]);
  });
});

describe("attendanceStats", () => {
  const past = expectedSessions([lecture], sem, "2026-11-02"); // 5 sessions
  const records = [rec("2026-10-05", "present"), rec("2026-10-12", "late"), rec("2026-10-19", "absent"), rec("2026-10-26", "excused")];

  it("counts statuses, rate and unrecorded sessions", () => {
    const s = attendanceStats(records, past, 13, null);
    expect(s).toMatchObject({ present: 1, late: 1, absent: 1, excused: 1, unrecorded: 1, counted: 3, status: "no_policy" });
    expect(s.rate).toBeCloseTo(66.667, 2);
  });

  it("derives allowed absences from a minimum rate", () => {
    const s = attendanceStats(records, past, 13, { min_percent: 80, max_absences: null, late_counts_as_absence: false, tracked_kinds: [] });
    expect(s.allowed_absences).toBe(2); // floor(13 × 0.2)
    expect(s.remaining_absences).toBe(1);
    expect(s.status).toBe("warning");
  });

  it("can count late arrivals as absences and uses the stricter limit", () => {
    const s = attendanceStats(records, past, 13, { min_percent: 80, max_absences: 1, late_counts_as_absence: true, tracked_kinds: [] });
    expect(s.absences_counted).toBe(2);
    expect(s.allowed_absences).toBe(1);
    expect(s.status).toBe("exceeded");
  });

  it("removes cancelled sessions from the semester total", () => {
    const s = attendanceStats([...records, rec("2026-11-02", "cancelled")], past, 13, { min_percent: 75, max_absences: null, late_counts_as_absence: false, tracked_kinds: [] });
    expect(s.sessions_in_semester).toBe(12);
    expect(s.allowed_absences).toBe(3);
    expect(s.unrecorded).toBe(0);
  });

  it("only counts tracked session kinds", () => {
    const s = attendanceStats([...records, rec("2026-10-07", "absent", { kind: "lab", schedule_id: "b" })], past, 13, { min_percent: null, max_absences: 5, late_counts_as_absence: false, tracked_kinds: ["lecture"] });
    expect(s.absent).toBe(1);
    expect(s.remaining_absences).toBe(4);
  });
});
