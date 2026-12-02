import { describe, expect, it } from "vitest";
import { buildAgenda, buildIcs, conflictsFor, expandOccurrences, findConflicts, itemsOnDay, parseIcs, type AgendaInput } from "./calendar";
import type { Assessment, CalendarEvent, Course, CourseSchedule, Semester } from "./types";
import { addMonths, zonedToInstant, startOfIsoWeek } from "./time";

const ts = "2026-01-01T00:00:00.000Z";
const ev = (extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: "e1",
  user_id: "u",
  course_id: null,
  kind: "personal",
  title: "Event",
  location: null,
  notes: null,
  start_date: "2026-11-30",
  end_date: "2026-11-30",
  start_time: "10:00",
  end_time: "11:00",
  all_day: false,
  recurrence: null,
  exdates: [],
  external_uid: null,
  subscription_id: null,
  created_at: ts,
  updated_at: ts,
  ...extra,
});

describe("time helpers", () => {
  it("adds months with clamping", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-11-15", 3)).toBe("2027-02-15");
  });
  it("finds the ISO week start", () => {
    expect(startOfIsoWeek("2026-11-29")).toBe("2026-11-23");
    expect(startOfIsoWeek("2026-11-30")).toBe("2026-11-30");
  });
  it("converts wall clock to instants across DST", () => {
    expect(zonedToInstant("2026-07-01", 9 * 60, "Europe/Sarajevo").toISOString()).toBe("2026-07-01T07:00:00.000Z");
    expect(zonedToInstant("2026-12-01", 9 * 60, "Europe/Sarajevo").toISOString()).toBe("2026-12-01T08:00:00.000Z");
    expect(zonedToInstant("2026-03-29", 3 * 60, "Europe/Sarajevo").toISOString()).toBe("2026-03-29T01:00:00.000Z");
  });
});

describe("expandOccurrences", () => {
  it("returns a one-off event inside the range", () => {
    expect(expandOccurrences(ev(), "2026-11-01", "2026-11-30")).toEqual(["2026-11-30"]);
    expect(expandOccurrences(ev(), "2026-12-01", "2026-12-31")).toEqual([]);
  });

  it("includes multi-day events that start before the range", () => {
    expect(expandOccurrences(ev({ start_date: "2026-11-28", end_date: "2026-12-02", all_day: true }), "2026-12-01", "2026-12-07")).toEqual(["2026-11-28"]);
  });

  it("expands weekly rules with several weekdays, interval and until", () => {
    const e = ev({ start_date: "2026-11-30", recurrence: { freq: "weekly", interval: 2, weekdays: [1, 3], until: "2026-12-31" } });
    expect(expandOccurrences(e, "2026-11-01", "2027-01-31")).toEqual(["2026-11-30", "2026-12-02", "2026-12-14", "2026-12-16", "2026-12-28", "2026-12-30"]);
  });

  it("does not produce occurrences before the start date", () => {
    const e = ev({ start_date: "2026-12-02", recurrence: { freq: "weekly", interval: 1, weekdays: [1, 3] } });
    expect(expandOccurrences(e, "2026-11-30", "2026-12-08")).toEqual(["2026-12-02", "2026-12-07"]);
  });

  it("honours count across the whole series, not just the range", () => {
    const e = ev({ recurrence: { freq: "daily", interval: 1, count: 3 } });
    expect(expandOccurrences(e, "2026-12-01", "2026-12-31")).toEqual(["2026-12-01", "2026-12-02"]);
  });

  it("skips excluded dates", () => {
    const e = ev({ recurrence: { freq: "daily", interval: 1, count: 3 }, exdates: ["2026-12-01"] });
    expect(expandOccurrences(e, "2026-11-01", "2026-12-31")).toEqual(["2026-11-30", "2026-12-02"]);
  });

  it("skips months without the day for monthly rules", () => {
    const e = ev({ start_date: "2027-01-31", end_date: "2027-01-31", recurrence: { freq: "monthly", interval: 1, count: 3 } });
    expect(expandOccurrences(e, "2027-01-01", "2027-06-30")).toEqual(["2027-01-31", "2027-03-31", "2027-05-31"]);
  });
});

const course: Course = {
  id: "c1", user_id: "u", semester_id: "s1", name: "Mechanics", code: null, description: null, credits: 6, credit_unit: "ECTS", color: "sage",
  category: null, tags: [], room: "Hall 2", learning_objectives: [], prerequisites: [], textbooks: [], target_grade: null, is_archived: false, position: 0, catalog_university: null, catalog_code: null, catalog_source_url: null, syllabus_version: null, section: null, enrollment_status: "in_progress", official_grade: null,  created_at: ts, updated_at: ts,
};
const semester: Semester = { id: "s1", user_id: "u", academic_year_id: null, name: "W", start_date: "2026-10-01", end_date: "2027-01-31", target_gpa: null, notes: null, is_archived: false, created_at: ts, updated_at: ts };
const lecture: CourseSchedule = { id: "l1", user_id: "u", course_id: "c1", kind: "lecture", weekday: 1, start_time: "10:30", end_time: "12:00", location: null, created_at: ts, updated_at: ts };
const exam: Assessment = {
  id: "a1", user_id: "u", course_id: "c1", category_id: "k", name: "Midterm", kind: "midterm", max_points: 100, earned_points: null, status: "pending",
  due_date: "2026-11-30", due_time: "09:00", min_required_percent: null, location: "Hall 1", notes: null, position: 0, replaces_assessment_id: null, created_at: ts, updated_at: ts,
};
const input: AgendaInput = { events: [ev()], schedules: [lecture], courses: [course], semesters: [semester], assessments: [exam], tasks: [], attendance: [] };

describe("agenda", () => {
  const items = buildAgenda(input, "2026-11-30", "2026-12-06");

  it("merges classes, events and assessments in time order", () => {
    expect(itemsOnDay(items, "2026-11-30").map((i) => i.source)).toEqual(["assessment", "event", "class"]);
    expect(items.find((i) => i.source === "class")?.location).toBe("Hall 2");
  });

  it("detects overlapping items", () => {
    const conflicts = findConflicts(items);
    // exam 09:00–11:00 overlaps event 10:00–11:00 and the lecture 10:30–12:00; event overlaps lecture.
    expect(conflicts).toHaveLength(3);
    expect(conflictsFor(items, "2026-11-30", 12 * 60, 13 * 60)).toEqual([]);
    expect(conflictsFor(items, "2026-11-30", 11 * 60 + 30, 13 * 60).map((i) => i.source)).toEqual(["class"]);
  });

  it("marks cancelled sessions and excludes them from conflicts", () => {
    const withCancel = buildAgenda(
      { ...input, attendance: [{ id: "r", user_id: "u", course_id: "c1", schedule_id: "l1", session_date: "2026-11-30", kind: "lecture", status: "cancelled", note: null, created_at: ts, updated_at: ts }] },
      "2026-11-30",
      "2026-11-30",
    );
    expect(withCancel.find((i) => i.source === "class")?.cancelled).toBe(true);
    expect(findConflicts(withCancel)).toHaveLength(1);
  });

  it("limits classes to the semester", () => {
    expect(buildAgenda(input, "2027-02-01", "2027-02-28").filter((i) => i.source === "class")).toEqual([]);
  });
});

describe("ICS", () => {
  it("round-trips events through export and import", () => {
    const events = [
      ev({ title: "Study group, room 3; bring notes", recurrence: { freq: "weekly", interval: 1, weekdays: [1, 4], until: "2026-12-31" }, exdates: ["2026-12-03"] }),
      ev({ id: "e2", title: "Holiday", all_day: true, start_time: null, end_time: null, start_date: "2026-12-24", end_date: "2026-12-26", kind: "holiday" }),
    ];
    const ics = buildIcs({ events, schedules: [lecture], courses: [course], semesters: [semester], assessments: [exam] }, { timeZone: "Europe/Sarajevo", now: new Date("2026-11-28T12:00:00Z") });
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    const parsed = parseIcs(ics, "Europe/Sarajevo");
    expect(parsed.errors).toEqual([]);
    const study = parsed.events.find((e) => e.title.startsWith("Study group"))!;
    expect(study.title).toBe("Study group, room 3; bring notes");
    expect(study).toMatchObject({ start_date: "2026-11-30", start_time: "10:00", end_time: "11:00", exdates: ["2026-12-03"] });
    expect(study.recurrence).toMatchObject({ freq: "weekly", weekdays: [1, 4], until: "2026-12-31" });
    const holiday = parsed.events.find((e) => e.title === "Holiday")!;
    expect(holiday).toMatchObject({ all_day: true, start_date: "2026-12-24", end_date: "2026-12-26" });
    const lec = parsed.events.find((e) => e.title === "Mechanics")!;
    expect(lec).toMatchObject({ start_date: "2026-10-05", start_time: "10:30" });
    expect(parsed.events.find((e) => e.title.startsWith("Midterm"))).toMatchObject({ start_time: "09:00", end_time: "11:00" });
  });

  it("converts UTC and foreign time zones into the student's zone", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "UID:1",
      "SUMMARY:UTC event",
      "DTSTART:20261201T080000Z",
      "DTEND:20261201T093000Z",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "UID:2",
      "SUMMARY:NY event",
      "DTSTART;TZID=America/New_York:20261201T090000",
      "DTEND;TZID=America/New_York:20261201T100000",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const r = parseIcs(ics, "Europe/Sarajevo");
    expect(r.events[0]).toMatchObject({ start_time: "09:00", end_time: "10:30" });
    expect(r.events[1]).toMatchObject({ start_time: "15:00", end_time: "16:00" });
  });

  it("unfolds long lines, skips modified occurrences and nested alarms", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "SUMMARY:A very long",
      "  title",
      "DTSTART;VALUE=DATE:20261201",
      "BEGIN:VALARM",
      "SUMMARY:Alarm",
      "END:VALARM",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "SUMMARY:Moved",
      "RECURRENCE-ID:20261202T090000Z",
      "DTSTART:20261203T090000Z",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");
    const r = parseIcs(ics, "UTC");
    expect(r.events).toHaveLength(1);
    expect(r.events[0]).toMatchObject({ title: "A very long title", all_day: true, start_date: "2026-12-01", end_date: "2026-12-01" });
    expect(r.skipped).toBe(1);
  });

  it("rejects non-calendar files and flags unsupported rules", () => {
    expect(parseIcs("hello", "UTC").errors[0]).toMatch(/iCalendar/);
    const yearly = parseIcs("BEGIN:VCALENDAR\nBEGIN:VEVENT\nSUMMARY:B\nDTSTART:20261201T090000\nRRULE:FREQ=YEARLY\nEND:VEVENT\nEND:VCALENDAR", "UTC");
    expect(yearly.events[0]!.recurrence).toBeNull();
    expect(yearly.events[0]!.warnings[0]).toMatch(/not supported/);
  });
});
