import { addDays, isoWeekday, minutesToTime, timeToMinutes } from "./time";
import type { ISODate, PlannerSettings } from "./types";

/**
 * Constraint-based study planner. Deterministic: the same inputs always give
 * the same proposal. It never writes anything — the UI shows the proposal and
 * the student approves (all or part of) it.
 *
 * Rules
 * - Blocks go only inside the daily study window, outside busy times (classes,
 *   events, already planned sessions) with a buffer, never on rest days.
 * - Total planned study per day stays under the daily maximum.
 * - Work is scheduled before its deadline: tasks by the day they're due (before
 *   their due time when given), exam preparation by the day before the exam.
 * - Earliest deadline first; at most two blocks per item per day, so exam
 *   preparation is spread over several days (spacing) instead of crammed.
 * - Whatever doesn't fit is reported, never silently dropped.
 */

export const DEFAULT_PLANNER: Required<PlannerSettings> = {
  day_start: "09:00",
  day_end: "21:00",
  max_daily_minutes: 180,
  block_minutes: 50,
  break_minutes: 10,
  rest_days: [],
  exam_prep_hours: 6,
};

export function plannerSettings(s: PlannerSettings | null | undefined): Required<PlannerSettings> {
  return { ...DEFAULT_PLANNER, ...Object.fromEntries(Object.entries(s ?? {}).filter(([, v]) => v != null)) };
}

export interface Busy {
  date: ISODate;
  start: number;
  end: number;
}

export interface Demand {
  key: string;
  title: string;
  kind: "task" | "exam";
  course_id: string | null;
  task_id: string | null;
  assessment_id: string | null;
  /** Last day work may be scheduled on. */
  deadline: ISODate;
  /** Work must end by this minute on the deadline day (task due time). */
  deadlineMinutes: number | null;
  minutes: number;
  /** Higher first among equal deadlines. */
  priority: number;
}

export interface ProposedSession {
  key: string;
  date: ISODate;
  start: number;
  end: number;
  title: string;
  course_id: string | null;
  task_id: string | null;
  assessment_id: string | null;
}

export interface PlanResult {
  sessions: ProposedSession[];
  unmet: { demand: Demand; missingMinutes: number; reason: string }[];
  minutesByDay: Map<ISODate, number>;
}

const MIN_BLOCK = 25;
const BUFFER = 10;

/** Free [start, end) intervals in the study window after removing busy time (with buffers). */
export function freeIntervals(windowStart: number, windowEnd: number, busy: { start: number; end: number }[], buffer = BUFFER): [number, number][] {
  const blocks = busy
    .map((b) => [Math.max(windowStart, b.start - buffer), Math.min(windowEnd, b.end + buffer)] as [number, number])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
  const free: [number, number][] = [];
  let cursor = windowStart;
  for (const [s, e] of blocks) {
    if (s > cursor) free.push([cursor, s]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < windowEnd) free.push([cursor, windowEnd]);
  return free;
}

export function planStudy(input: { today: ISODate; nowMinutes: number; horizonDays: number; settings: PlannerSettings | null | undefined; busy: Busy[]; demands: Demand[]; existingMinutesByDay?: Map<ISODate, number> }): PlanResult {
  const s = plannerSettings(input.settings);
  const winStart = timeToMinutes(s.day_start);
  const winEnd = timeToMinutes(s.day_end);
  const lastDay = addDays(input.today, Math.max(0, input.horizonDays - 1));
  const used = new Map<ISODate, number>(input.existingMinutesByDay ?? []);
  const busyByDay = new Map<ISODate, { start: number; end: number }[]>();
  for (const b of input.busy) busyByDay.set(b.date, [...(busyByDay.get(b.date) ?? []), { start: b.start, end: b.end }]);
  const sessions: ProposedSession[] = [];
  const unmet: PlanResult["unmet"] = [];

  const demands = [...input.demands].filter((d) => d.minutes > 0).sort((a, b) => a.deadline.localeCompare(b.deadline) || b.priority - a.priority || a.key.localeCompare(b.key));

  const daysFor = (d: Demand): ISODate[] => {
    const out: ISODate[] = [];
    const end = d.deadline < lastDay ? d.deadline : lastDay;
    for (let day = input.today; day <= end; day = addDays(day, 1)) if (!s.rest_days.includes(isoWeekday(day))) out.push(day);
    return out;
  };

  const place = (d: Demand, day: ISODate, want: number): ProposedSession | null => {
    const capacity = s.max_daily_minutes - (used.get(day) ?? 0);
    if (capacity < MIN_BLOCK) return null;
    let start = winStart;
    if (day === input.today) start = Math.max(start, Math.ceil((input.nowMinutes + 5) / 15) * 15);
    let end = winEnd;
    if (day === d.deadline && d.deadlineMinutes != null) end = Math.min(end, d.deadlineMinutes - BUFFER);
    if (end - start < MIN_BLOCK) return null;
    const taken = [...(busyByDay.get(day) ?? [])];
    for (const f of freeIntervals(start, end, taken)) {
      const len = Math.min(want, capacity, f[1] - f[0]);
      if (len >= MIN_BLOCK || (len === want && len > 0)) {
        const block = { key: d.key, date: day, start: f[0], end: f[0] + len, title: d.title, course_id: d.course_id, task_id: d.task_id, assessment_id: d.assessment_id };
        busyByDay.set(day, [...taken, { start: block.start, end: block.end + s.break_minutes - BUFFER }]);
        used.set(day, (used.get(day) ?? 0) + len);
        return block;
      }
    }
    return null;
  };

  for (const d of demands) {
    let remaining = d.minutes;
    const days = daysFor(d);
    if (!days.length) {
      unmet.push({ demand: d, missingMinutes: remaining, reason: d.deadline < input.today ? "The deadline has passed." : "No study days before the deadline (rest days or outside the planning window)." });
      continue;
    }
    // Exams: start from the earliest day so practice is spaced; at most two blocks per day per item.
    const perDay = new Map<ISODate, number>();
    let progress = true;
    while (remaining > 0 && progress) {
      progress = false;
      for (const day of days) {
        if (remaining <= 0) break;
        if ((perDay.get(day) ?? 0) >= 2) continue;
        const block = place(d, day, Math.min(s.block_minutes, remaining));
        if (!block) continue;
        sessions.push(block);
        perDay.set(day, (perDay.get(day) ?? 0) + 1);
        remaining -= block.end - block.start;
        progress = true;
      }
    }
    if (remaining > 0) unmet.push({ demand: d, missingMinutes: remaining, reason: "Not enough free study time before the deadline. Raise the daily maximum, widen the study window, or start earlier." });
  }

  sessions.sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  return { sessions, unmet, minutesByDay: used };
}

/** Minutes of prep to plan for an exam worth `weight`% of the course. */
export function examPrepMinutes(weight: number | null, settings: PlannerSettings | null | undefined): number {
  const s = plannerSettings(settings);
  const factor = weight == null ? 1 : Math.min(2, Math.max(0.5, weight / 25));
  return Math.round((s.exam_prep_hours * 60 * factor) / 5) * 5;
}

export function formatClock(minutes: number): string {
  return minutesToTime(Math.max(0, Math.min(24 * 60 - 1, minutes)));
}
