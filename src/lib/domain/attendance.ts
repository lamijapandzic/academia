import type { AttendancePolicy, AttendanceRecord, CourseSchedule, ISODate, Semester, SessionKind } from "./types";
import { addDays, isoWeekday } from "./time";

export interface ExpectedSession {
  schedule: CourseSchedule;
  date: ISODate;
}

/** Sessions of the given schedules within the semester, up to and including `until`. */
export function expectedSessions(
  schedules: CourseSchedule[],
  semester: Pick<Semester, "start_date" | "end_date">,
  until: ISODate,
  kinds?: SessionKind[],
): ExpectedSession[] {
  const end = until < semester.end_date ? until : semester.end_date;
  const out: ExpectedSession[] = [];
  for (const s of schedules) {
    if (kinds && kinds.length && !kinds.includes(s.kind)) continue;
    for (let d = addDays(semester.start_date, (s.weekday - isoWeekday(semester.start_date) + 7) % 7); d <= end; d = addDays(d, 7)) {
      out.push({ schedule: s, date: d });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.schedule.start_time.localeCompare(b.schedule.start_time));
}

export interface AttendanceStats {
  present: number;
  late: number;
  absent: number;
  excused: number;
  cancelled: number;
  /** Past sessions without a record. */
  unrecorded: number;
  /** Sessions that count toward the rate (held and recorded, not excused). */
  counted: number;
  /** Attendance rate in percent among counted sessions, null if none. */
  rate: number | null;
  /** Absences that count against the limit (late may count, per policy). */
  absences_counted: number;
  /** Total sessions expected in the whole semester (minus cancelled). */
  sessions_in_semester: number;
  /** Absences allowed by the policy (explicit or derived from the minimum rate), null if no policy. */
  allowed_absences: number | null;
  remaining_absences: number | null;
  status: "ok" | "warning" | "exceeded" | "no_policy";
}

/**
 * Attendance statistics under a course policy. Excused and cancelled sessions
 * are excluded from the rate. When only a minimum rate is given, the absence
 * allowance is derived from the number of sessions in the whole semester.
 */
export function attendanceStats(
  records: AttendanceRecord[],
  pastSessions: ExpectedSession[],
  semesterSessions: number,
  policy: Pick<AttendancePolicy, "min_percent" | "max_absences" | "late_counts_as_absence" | "tracked_kinds"> | null,
): AttendanceStats {
  const kinds = policy?.tracked_kinds?.length ? new Set(policy.tracked_kinds) : null;
  const relevant = records.filter((r) => !kinds || kinds.has(r.kind));
  const count = (s: AttendanceRecord["status"]) => relevant.filter((r) => r.status === s).length;
  const present = count("present");
  const late = count("late");
  const absent = count("absent");
  const excused = count("excused");
  const cancelled = count("cancelled");
  const recordedKeys = new Set(relevant.filter((r) => r.schedule_id).map((r) => `${r.schedule_id}:${r.session_date}`));
  const unrecorded = pastSessions.filter((s) => !recordedKeys.has(`${s.schedule.id}:${s.date}`)).length;
  const lateAsAbsence = policy?.late_counts_as_absence ?? false;
  const attended = present + (lateAsAbsence ? 0 : late);
  const absencesCounted = absent + (lateAsAbsence ? late : 0);
  const counted = present + late + absent;
  const rate = counted > 0 ? (attended / counted) * 100 : null;
  const inSemester = Math.max(0, semesterSessions - cancelled);

  let allowed: number | null = null;
  if (policy?.max_absences != null) allowed = policy.max_absences;
  if (policy?.min_percent != null) {
    const fromRate = Math.floor(inSemester * (1 - policy.min_percent / 100) + 1e-9);
    allowed = allowed == null ? fromRate : Math.min(allowed, fromRate);
  }
  const remaining = allowed == null ? null : allowed - absencesCounted;
  let status: AttendanceStats["status"] = "no_policy";
  if (allowed != null) status = remaining! < 0 ? "exceeded" : remaining! <= 1 ? "warning" : "ok";

  return {
    present,
    late,
    absent,
    excused,
    cancelled,
    unrecorded,
    counted,
    rate,
    absences_counted: absencesCounted,
    sessions_in_semester: inSemester,
    allowed_absences: allowed,
    remaining_absences: remaining,
    status,
  };
}
