/**
 * Calendar logic: recurrence expansion, the unified agenda (custom events,
 * class sessions, assessments and tasks), conflict detection, and ICS
 * import/export. All times are wall-clock in the student's time zone.
 */
import type { StudySession,
  Assessment,
  AttendanceRecord,
  CalendarEvent,
  Course,
  CourseSchedule,
  EventKind,
  EventRecurrence,
  ISODate,
  Semester,
  Task,
} from "./types";
import { addDays, addMonths, daysBetween, isoWeekday, minutesToTime, timeToMinutes, wallClock, zonedToInstant } from "./time";

export type CalendarSource = "event" | "class" | "assessment" | "task" | "study";

export interface CalendarItem {
  /** Unique per occurrence. */
  key: string;
  source: CalendarSource;
  source_id: string;
  title: string;
  kind: EventKind;
  course_id: string | null;
  date: ISODate;
  /** Inclusive last day (multi-day all-day events). */
  end_date: ISODate;
  start_minutes: number | null;
  end_minutes: number | null;
  all_day: boolean;
  location: string | null;
  /** Only custom events can be moved or edited in the calendar. */
  editable: boolean;
  recurring: boolean;
  cancelled: boolean;
  done: boolean;
}

const MAX_OCCURRENCES = 1000;

/** Occurrence start dates of an event that overlap [from, to] (inclusive). */
export function expandOccurrences(event: Pick<CalendarEvent, "start_date" | "end_date" | "recurrence" | "exdates">, from: ISODate, to: ISODate): ISODate[] {
  const span = Math.max(0, daysBetween(event.start_date, event.end_date));
  const excluded = new Set(event.exdates ?? []);
  const overlaps = (d: ISODate) => d <= to && addDays(d, span) >= from;
  const r = event.recurrence;
  if (!r) return overlaps(event.start_date) && !excluded.has(event.start_date) ? [event.start_date] : [];

  const interval = Math.max(1, Math.floor(r.interval || 1));
  const until = r.until ?? null;
  const limit = r.count != null ? Math.max(0, Math.floor(r.count)) : Infinity;
  const result: ISODate[] = [];
  let produced = 0;
  const accept = (d: ISODate): boolean => {
    if (until && d > until) return false;
    if (produced >= limit) return false;
    produced++;
    if (overlaps(d) && !excluded.has(d)) result.push(d);
    return true;
  };

  if (r.freq === "daily") {
    for (let i = 0, d = event.start_date; i < MAX_OCCURRENCES && d <= to; i++, d = addDays(event.start_date, i * interval)) {
      if (!accept(d)) break;
    }
  } else if (r.freq === "weekly") {
    const weekdays = [...new Set(r.weekdays?.length ? r.weekdays : [isoWeekday(event.start_date)])].sort((a, b) => a - b);
    const weekStart = addDays(event.start_date, 1 - isoWeekday(event.start_date));
    outer: for (let w = 0; w < MAX_OCCURRENCES; w++) {
      const monday = addDays(weekStart, w * 7 * interval);
      if (monday > to) break;
      for (const wd of weekdays) {
        const d = addDays(monday, wd - 1);
        if (d < event.start_date) continue;
        if (d > to) break outer;
        if (!accept(d)) break outer;
      }
    }
  } else {
    for (let i = 0; i < MAX_OCCURRENCES; i++) {
      const d = addMonths(event.start_date, i * interval);
      if (d > to) break;
      // Skip months that do not contain the day (e.g. the 31st) rather than shifting it.
      if (d.slice(8) !== event.start_date.slice(8)) continue;
      if (!accept(d)) break;
    }
  }
  return result;
}

function eventItems(events: CalendarEvent[], from: ISODate, to: ISODate): CalendarItem[] {
  return events.flatMap((e) => {
    const span = Math.max(0, daysBetween(e.start_date, e.end_date));
    return expandOccurrences(e, from, to).map((date) => ({
      key: `event:${e.id}:${date}`,
      source: "event" as const,
      source_id: e.id,
      title: e.title,
      kind: e.kind,
      course_id: e.course_id,
      date,
      end_date: addDays(date, span),
      start_minutes: e.all_day || !e.start_time ? null : timeToMinutes(e.start_time),
      end_minutes: e.all_day || !e.end_time ? null : timeToMinutes(e.end_time),
      all_day: e.all_day || !e.start_time,
      location: e.location,
      editable: true,
      recurring: Boolean(e.recurrence),
      cancelled: false,
      done: false,
    }));
  });
}

function classItems(
  schedules: CourseSchedule[],
  courses: Course[],
  semesters: Semester[],
  attendance: AttendanceRecord[],
  from: ISODate,
  to: ISODate,
): CalendarItem[] {
  const courseById = new Map(courses.filter((c) => !c.is_archived).map((c) => [c.id, c]));
  const semById = new Map(semesters.filter((s) => !s.is_archived).map((s) => [s.id, s]));
  const cancelled = new Set(attendance.filter((a) => a.status === "cancelled" && a.schedule_id).map((a) => `${a.schedule_id}:${a.session_date}`));
  const items: CalendarItem[] = [];
  for (const s of schedules) {
    const course = courseById.get(s.course_id);
    const sem = course ? semById.get(course.semester_id) : undefined;
    if (!course || !sem) continue;
    const start = sem.start_date > from ? sem.start_date : from;
    const end = sem.end_date < to ? sem.end_date : to;
    if (start > end) continue;
    let d = addDays(start, (s.weekday - isoWeekday(start) + 7) % 7);
    for (; d <= end; d = addDays(d, 7)) {
      items.push({
        key: `class:${s.id}:${d}`,
        source: "class",
        source_id: s.id,
        title: course.name,
        kind: s.kind === "office_hours" ? "office_hours" : s.kind === "seminar" ? "lecture" : s.kind,
        course_id: course.id,
        date: d,
        end_date: d,
        start_minutes: timeToMinutes(s.start_time),
        end_minutes: timeToMinutes(s.end_time),
        all_day: false,
        location: s.location ?? course.room,
        editable: false,
        recurring: true,
        cancelled: cancelled.has(`${s.id}:${d}`),
        done: false,
      });
    }
  }
  return items;
}

const ASSESSMENT_EVENT_KIND: Record<Assessment["kind"], EventKind> = {
  exam: "exam",
  midterm: "exam",
  quiz: "quiz",
  assignment: "assignment",
  project: "assignment",
  presentation: "presentation",
  lab: "lab",
  participation: "assignment",
  other: "assignment",
};

function assessmentItems(assessments: Assessment[], courses: Course[], from: ISODate, to: ISODate): CalendarItem[] {
  const courseById = new Map(courses.filter((c) => !c.is_archived).map((c) => [c.id, c]));
  return assessments
    .filter((a) => a.due_date && a.due_date >= from && a.due_date <= to && courseById.has(a.course_id) && a.status !== "excused")
    .map((a) => {
      const start = a.due_time ? timeToMinutes(a.due_time) : null;
      const isExam = a.kind === "exam" || a.kind === "midterm" || a.kind === "quiz";
      return {
        key: `assessment:${a.id}`,
        source: "assessment" as const,
        source_id: a.id,
        title: `${a.name} · ${courseById.get(a.course_id)!.name}`,
        kind: ASSESSMENT_EVENT_KIND[a.kind],
        course_id: a.course_id,
        date: a.due_date!,
        end_date: a.due_date!,
        start_minutes: start,
        // Exams get a nominal 2h block; deadlines are a point in time.
        end_minutes: start == null ? null : Math.min(24 * 60, start + (isExam ? 120 : 30)),
        all_day: start == null,
        location: a.location,
        editable: false,
        recurring: false,
        cancelled: false,
        done: a.status === "graded",
      };
    });
}

function taskItems(tasks: Task[], from: ISODate, to: ISODate): CalendarItem[] {
  return tasks
    .filter((t) => t.due_date && t.due_date >= from && t.due_date <= to)
    .map((t) => {
      const start = t.due_time ? timeToMinutes(t.due_time) : null;
      return {
        key: `task:${t.id}`,
        source: "task" as const,
        source_id: t.id,
        title: t.title,
        kind: "assignment" as const,
        course_id: t.course_id,
        date: t.due_date!,
        end_date: t.due_date!,
        start_minutes: start,
        end_minutes: start == null ? null : Math.min(24 * 60, start + 30),
        all_day: start == null,
        location: null,
        editable: false,
        recurring: false,
        cancelled: false,
        done: t.status === "completed" || t.status === "submitted",
      };
    });
}

export interface AgendaInput {
  events: CalendarEvent[];
  schedules: CourseSchedule[];
  courses: Course[];
  semesters: Semester[];
  assessments: Assessment[];
  tasks: Task[];
  attendance: AttendanceRecord[];
  /** Planned study blocks (Phase 6); optional so older callers keep working. */
  studySessions?: StudySession[];
}

/** Every calendar item overlapping [from, to], sorted by date then time (all-day first). */
export function buildAgenda(input: AgendaInput, from: ISODate, to: ISODate): CalendarItem[] {
  return [
    ...eventItems(input.events, from, to),
    ...classItems(input.schedules, input.courses, input.semesters, input.attendance, from, to),
    ...assessmentItems(input.assessments, input.courses, from, to),
    ...taskItems(input.tasks, from, to),
    ...(input.studySessions ?? [])
      .filter((s) => s.session_date >= from && s.session_date <= to && s.status !== "skipped")
      .map((s) => ({
        key: `study:${s.id}`,
        source: "study" as const,
        source_id: s.id,
        title: s.title,
        kind: "study" as const,
        course_id: s.course_id,
        date: s.session_date,
        end_date: s.session_date,
        start_minutes: timeToMinutes(s.start_time),
        end_minutes: timeToMinutes(s.end_time),
        all_day: false,
        location: null,
        editable: false,
        recurring: false,
        cancelled: false,
        done: s.status === "done",
      })),
  ].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(b.all_day) - Number(a.all_day) ||
      (a.start_minutes ?? -1) - (b.start_minutes ?? -1) ||
      a.title.localeCompare(b.title),
  );
}

/** Items visible on one day (multi-day events appear on each day they span). */
export function itemsOnDay(items: CalendarItem[], date: ISODate): CalendarItem[] {
  return items.filter((i) => i.date <= date && i.end_date >= date);
}

export interface CalendarConflict {
  a: CalendarItem;
  b: CalendarItem;
  date: ISODate;
  overlap_minutes: number;
}

/** Overlapping timed items on the same day. Cancelled sessions, tasks and deadlines (no duration) are ignored. */
export function findConflicts(items: CalendarItem[]): CalendarConflict[] {
  const timed = items
    .filter((i) => !i.all_day && !i.cancelled && i.source !== "task" && i.start_minutes != null && i.end_minutes != null && i.end_minutes > i.start_minutes)
    .sort((x, y) => x.date.localeCompare(y.date) || x.start_minutes! - y.start_minutes!);
  const out: CalendarConflict[] = [];
  for (let i = 0; i < timed.length; i++) {
    const a = timed[i]!;
    for (let j = i + 1; j < timed.length; j++) {
      const b = timed[j]!;
      if (b.date !== a.date || b.start_minutes! >= a.end_minutes!) break;
      out.push({ a, b, date: a.date, overlap_minutes: Math.min(a.end_minutes!, b.end_minutes!) - b.start_minutes! });
    }
  }
  return out;
}

/** Conflicts that would be caused by placing a candidate time block on a date. */
export function conflictsFor(items: CalendarItem[], date: ISODate, start: number, end: number, ignoreKey?: string): CalendarItem[] {
  return items.filter(
    (i) =>
      i.key !== ignoreKey &&
      !i.all_day &&
      !i.cancelled &&
      i.source !== "task" &&
      i.date === date &&
      i.start_minutes != null &&
      i.end_minutes != null &&
      i.start_minutes < end &&
      start < i.end_minutes,
  );
}

/** Whole days from today until `date` (negative if past). */
export function countdownDays(today: ISODate, date: ISODate): number {
  return daysBetween(today, date);
}

/* ------------------------------------------------------------------ */
/* ICS export                                                          */
/* ------------------------------------------------------------------ */

function icsEscape(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Folds content lines to 75 octets as required by RFC 5545. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += ch;
    size += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const ymd = (d: ISODate) => d.replaceAll("-", "");

function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

const RRULE_DAYS = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

function rrule(r: EventRecurrence, start: ISODate): string {
  const parts = [`FREQ=${r.freq.toUpperCase()}`];
  if (r.interval > 1) parts.push(`INTERVAL=${r.interval}`);
  if (r.freq === "weekly") parts.push(`BYDAY=${(r.weekdays?.length ? r.weekdays : [isoWeekday(start)]).map((d) => RRULE_DAYS[d - 1]).join(",")}`);
  if (r.until) parts.push(`UNTIL=${ymd(r.until)}`);
  else if (r.count) parts.push(`COUNT=${r.count}`);
  return parts.join(";");
}

export interface IcsExportOptions {
  timeZone: string;
  now?: Date;
  calendarName?: string;
}

/**
 * Builds an iCalendar file. Custom events keep their recurrence rules; class
 * sessions are exported as weekly series bounded by the semester; assessments
 * as single events. Times are emitted as UTC instants computed from the
 * student's time zone, which every calendar client understands.
 */
export function buildIcs(
  input: { events: CalendarEvent[]; schedules: CourseSchedule[]; courses: Course[]; semesters: Semester[]; assessments: Assessment[] },
  options: IcsExportOptions,
): string {
  const stamp = utcStamp(options.now ?? new Date());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Academia//Academia Calendar//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  if (options.calendarName) lines.push(`X-WR-CALNAME:${icsEscape(options.calendarName)}`);
  const timed = (date: ISODate, minutes: number) => utcStamp(zonedToInstant(date, minutes, options.timeZone));

  const push = (uid: string, summary: string, body: string[], extra: { location?: string | null; description?: string | null } = {}) => {
    lines.push("BEGIN:VEVENT", `UID:${uid}`, `DTSTAMP:${stamp}`, ...body, `SUMMARY:${icsEscape(summary)}`);
    if (extra.location) lines.push(`LOCATION:${icsEscape(extra.location)}`);
    if (extra.description) lines.push(`DESCRIPTION:${icsEscape(extra.description)}`);
    lines.push("END:VEVENT");
  };

  for (const e of input.events) {
    const body: string[] = [];
    if (e.all_day || !e.start_time) {
      body.push(`DTSTART;VALUE=DATE:${ymd(e.start_date)}`, `DTEND;VALUE=DATE:${ymd(addDays(e.end_date, 1))}`);
    } else {
      const startMin = timeToMinutes(e.start_time);
      const endMin = e.end_time ? timeToMinutes(e.end_time) : startMin + 60;
      body.push(`DTSTART:${timed(e.start_date, startMin)}`, `DTEND:${timed(e.end_date, endMin)}`);
    }
    if (e.recurrence) body.push(`RRULE:${rrule(e.recurrence, e.start_date)}`);
    for (const ex of e.exdates ?? []) {
      body.push(e.all_day || !e.start_time ? `EXDATE;VALUE=DATE:${ymd(ex)}` : `EXDATE:${timed(ex, timeToMinutes(e.start_time))}`);
    }
    push(e.external_uid ?? `${e.id}@academia`, e.title, body, { location: e.location, description: e.notes });
  }

  const courseById = new Map(input.courses.filter((c) => !c.is_archived).map((c) => [c.id, c]));
  const semById = new Map(input.semesters.map((s) => [s.id, s]));
  for (const s of input.schedules) {
    const course = courseById.get(s.course_id);
    const sem = course ? semById.get(course.semester_id) : undefined;
    if (!course || !sem || sem.is_archived) continue;
    const first = addDays(sem.start_date, (s.weekday - isoWeekday(sem.start_date) + 7) % 7);
    if (first > sem.end_date) continue;
    const startMin = timeToMinutes(s.start_time);
    const untilInstant = timed(sem.end_date, 23 * 60 + 59);
    push(`${s.id}@academia`, `${course.name}${s.kind === "lecture" ? "" : ` (${s.kind.replace("_", " ")})`}`, [
      `DTSTART:${timed(first, startMin)}`,
      `DTEND:${timed(first, timeToMinutes(s.end_time))}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${RRULE_DAYS[s.weekday - 1]};UNTIL=${untilInstant}`,
    ], { location: s.location ?? course.room });
  }

  for (const a of input.assessments) {
    const course = courseById.get(a.course_id);
    if (!course || !a.due_date || a.status === "excused") continue;
    const body = a.due_time
      ? [`DTSTART:${timed(a.due_date, timeToMinutes(a.due_time))}`, `DTEND:${timed(a.due_date, Math.min(24 * 60 - 1, timeToMinutes(a.due_time) + (["exam", "midterm", "quiz"].includes(a.kind) ? 120 : 30)))}`]
      : [`DTSTART;VALUE=DATE:${ymd(a.due_date)}`, `DTEND;VALUE=DATE:${ymd(addDays(a.due_date, 1))}`];
    push(`${a.id}@academia`, `${a.name} — ${course.name}`, body, { location: a.location });
  }

  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/* ------------------------------------------------------------------ */
/* ICS import                                                          */
/* ------------------------------------------------------------------ */

export interface ParsedIcsEvent {
  uid: string | null;
  title: string;
  location: string | null;
  notes: string | null;
  start_date: ISODate;
  end_date: ISODate;
  start_time: string | null;
  end_time: string | null;
  all_day: boolean;
  recurrence: EventRecurrence | null;
  exdates: ISODate[];
  /** Human-readable reasons when something could not be represented exactly. */
  warnings: string[];
}

export interface IcsParseResult {
  events: ParsedIcsEvent[];
  skipped: number;
  errors: string[];
}

function unfold(text: string): string[] {
  return text.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/).filter((l) => l.length > 0);
}

function unescapeText(v: string): string {
  return v.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
}

interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

function parseLine(line: string): Prop | null {
  const colon = line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  if (colon < 0) return null;
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const [name, ...rawParams] = head.split(";");
  const params: Record<string, string> = {};
  for (const p of rawParams) {
    const eq = p.indexOf("=");
    if (eq > 0) params[p.slice(0, eq).toUpperCase()] = p.slice(eq + 1).replace(/^"|"$/g, "");
  }
  return { name: (name ?? "").toUpperCase(), params, value };
}

/** Converts an ICS date-time property to a wall-clock date and minutes in `timeZone`. */
function toWall(p: Prop, timeZone: string): { date: ISODate; minutes: number | null } | null {
  const v = p.value.trim();
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v);
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (p.params.VALUE === "DATE" || m[4] == null) return { date, minutes: null };
  const minutes = Number(m[4]) * 60 + Number(m[5]);
  if (m[7] === "Z") {
    const instant = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)));
    const wc = wallClock(instant, timeZone);
    return { date: wc.date, minutes: wc.minutes };
  }
  const tzid = p.params.TZID;
  if (tzid && tzid !== timeZone) {
    const instant = zonedToInstant(date, minutes, tzid);
    const wc = wallClock(instant, timeZone);
    return { date: wc.date, minutes: wc.minutes };
  }
  // Floating time, or already in the student's zone.
  return { date, minutes };
}

function parseRrule(value: string, start: ISODate, timeZone: string, warnings: string[]): EventRecurrence | null {
  const parts = Object.fromEntries(
    value.split(";").map((kv) => {
      const [k, v] = kv.split("=");
      return [(k ?? "").toUpperCase(), v ?? ""];
    }),
  );
  const freq = (parts.FREQ ?? "").toLowerCase();
  if (freq !== "daily" && freq !== "weekly" && freq !== "monthly") {
    warnings.push(`Recurrence "${parts.FREQ}" is not supported; only the first occurrence was imported.`);
    return null;
  }
  const r: EventRecurrence = { freq, interval: Math.max(1, Number(parts.INTERVAL || 1)) };
  if (parts.BYDAY) {
    const days = parts.BYDAY.split(",").map((d) => RRULE_DAYS.indexOf(d.replace(/^[+-]?\d+/, "").toUpperCase()) + 1).filter((d) => d > 0);
    if (freq === "weekly") r.weekdays = days;
    else warnings.push("Complex day rules were simplified.");
  }
  if (parts.UNTIL) {
    const until = toWall({ name: "UNTIL", params: {}, value: parts.UNTIL }, timeZone);
    r.until = until?.date ?? null;
  }
  if (parts.COUNT) r.count = Math.max(1, Number(parts.COUNT));
  if (parts.BYMONTHDAY || parts.BYSETPOS || parts.BYMONTH) warnings.push("Some recurrence details were simplified.");
  void start;
  return r;
}

/**
 * Parses VEVENTs from an iCalendar file into wall-clock events in the
 * student's time zone. Supports DATE and DATE-TIME (UTC, TZID, floating),
 * DAILY/WEEKLY/MONTHLY RRULEs with INTERVAL, BYDAY, UNTIL and COUNT, and
 * EXDATE. Nothing is saved — the caller shows a preview for confirmation.
 */
export function parseIcs(text: string, timeZone: string): IcsParseResult {
  const lines = unfold(text);
  const events: ParsedIcsEvent[] = [];
  const errors: string[] = [];
  let skipped = 0;
  if (!lines.some((l) => l.toUpperCase().startsWith("BEGIN:VCALENDAR"))) {
    return { events, skipped, errors: ["This doesn't look like an iCalendar (.ics) file."] };
  }
  let current: Prop[] | null = null;
  let depth = 0;
  for (const line of lines) {
    const upper = line.toUpperCase();
    if (upper === "BEGIN:VEVENT") {
      current = [];
      depth = 0;
      continue;
    }
    if (current && upper.startsWith("BEGIN:")) depth++;
    if (current && upper.startsWith("END:") && upper !== "END:VEVENT") {
      depth--;
      continue;
    }
    if (upper === "END:VEVENT" && current) {
      const props = current;
      current = null;
      const get = (n: string) => props.find((p) => p.name === n);
      const dtstart = get("DTSTART");
      const start = dtstart ? toWall(dtstart, timeZone) : null;
      if (!start) {
        skipped++;
        continue;
      }
      const warnings: string[] = [];
      const dtend = get("DTEND");
      let end = dtend ? toWall(dtend, timeZone) : null;
      const allDay = start.minutes == null;
      let endDate = start.date;
      let endTime: string | null = null;
      if (allDay) {
        // DTEND for all-day events is exclusive.
        if (end) endDate = addDays(end.date, -1) < start.date ? start.date : addDays(end.date, -1);
      } else {
        if (!end) end = { date: start.date, minutes: start.minutes! + 60 };
        if (end.date !== start.date) {
          warnings.push("Ends on a later day; imported as ending at midnight.");
          endTime = "23:59";
        } else endTime = minutesToTime(Math.max(end.minutes ?? start.minutes! + 60, start.minutes! + 5));
      }
      const rr = get("RRULE");
      const exdates = props
        .filter((p) => p.name === "EXDATE")
        .flatMap((p) => p.value.split(",").map((v) => toWall({ ...p, value: v }, timeZone)?.date))
        .filter((d): d is string => Boolean(d));
      if (props.some((p) => p.name === "RECURRENCE-ID")) {
        skipped++;
        continue; // Modified single occurrences are not supported yet.
      }
      events.push({
        uid: get("UID")?.value ?? null,
        title: unescapeText(get("SUMMARY")?.value ?? "Untitled event").slice(0, 200),
        location: get("LOCATION") ? unescapeText(get("LOCATION")!.value).slice(0, 200) : null,
        notes: get("DESCRIPTION") ? unescapeText(get("DESCRIPTION")!.value).slice(0, 4000) : null,
        start_date: start.date,
        end_date: endDate,
        start_time: allDay ? null : minutesToTime(start.minutes!),
        end_time: allDay ? null : endTime,
        all_day: allDay,
        recurrence: rr ? parseRrule(rr.value, start.date, timeZone, warnings) : null,
        exdates,
        warnings,
      });
      continue;
    }
    if (current && depth === 0) {
      const p = parseLine(line);
      if (p) current.push(p);
    }
  }
  if (events.length === 0 && errors.length === 0) errors.push("No events were found in this file.");
  return { events, skipped, errors };
}
