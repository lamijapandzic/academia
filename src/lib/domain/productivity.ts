import { addDays, daysBetween, startOfIsoWeek } from "./time";
import type { FocusSession, ISODate, NotificationKind } from "./types";

/* ------------------------------------------------------------------ */
/* Focus timer                                                          */
/* ------------------------------------------------------------------ */

export interface PomodoroConfig {
  focus: number;
  shortBreak: number;
  longBreak: number;
  longEvery: number;
}

export const POMODORO: PomodoroConfig = { focus: 25, shortBreak: 5, longBreak: 15, longEvery: 4 };

export type Phase = "focus" | "short_break" | "long_break";

/** The phase after `phase`, given how many focus rounds have been completed. */
export function nextPhase(phase: Phase, completedFocus: number, cfg: PomodoroConfig = POMODORO): Phase {
  if (phase !== "focus") return "focus";
  return completedFocus > 0 && completedFocus % cfg.longEvery === 0 ? "long_break" : "short_break";
}

export function phaseMinutes(phase: Phase, cfg: PomodoroConfig = POMODORO): number {
  return phase === "focus" ? cfg.focus : phase === "short_break" ? cfg.shortBreak : cfg.longBreak;
}

/**
 * Focused seconds of a running timer: wall-clock time since start minus paused
 * time. Pauses are [start, end) epoch-ms pairs; an open pause has end = null.
 */
export function focusedSeconds(startedAt: number, now: number, pauses: { start: number; end: number | null }[]): number {
  const paused = pauses.reduce((s, p) => s + ((p.end ?? now) - p.start), 0);
  return Math.max(0, Math.floor((now - startedAt - paused) / 1000));
}

/* ------------------------------------------------------------------ */
/* Study time analytics                                                 */
/* ------------------------------------------------------------------ */

export function localDate(iso: string): ISODate {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Focus minutes per day for the `days` days ending today (oldest first). */
export function minutesPerDay(sessions: Pick<FocusSession, "started_at" | "focus_minutes">[], today: ISODate, days: number): { date: ISODate; minutes: number }[] {
  const out = Array.from({ length: days }, (_, i) => ({ date: addDays(today, i - days + 1), minutes: 0 }));
  const idx = new Map(out.map((d, i) => [d.date, i]));
  for (const s of sessions) {
    const i = idx.get(localDate(s.started_at));
    if (i != null) out[i]!.minutes += s.focus_minutes;
  }
  return out.map((d) => ({ ...d, minutes: Math.round(d.minutes) }));
}

/** Focus minutes per ISO week (Monday start) for the last `weeks` weeks. */
export function minutesPerWeek(sessions: Pick<FocusSession, "started_at" | "focus_minutes">[], today: ISODate, weeks: number): { week: ISODate; minutes: number }[] {
  const thisWeek = startOfIsoWeek(today);
  const out = Array.from({ length: weeks }, (_, i) => ({ week: addDays(thisWeek, (i - weeks + 1) * 7), minutes: 0 }));
  const idx = new Map(out.map((w, i) => [w.week, i]));
  for (const s of sessions) {
    const i = idx.get(startOfIsoWeek(localDate(s.started_at)));
    if (i != null) out[i]!.minutes += s.focus_minutes;
  }
  return out.map((w) => ({ ...w, minutes: Math.round(w.minutes) }));
}

export function minutesByCourse(sessions: Pick<FocusSession, "course_id" | "focus_minutes">[]): Map<string | null, number> {
  const m = new Map<string | null, number>();
  for (const s of sessions) m.set(s.course_id, (m.get(s.course_id) ?? 0) + s.focus_minutes);
  return m;
}

/** Consecutive days (ending today or yesterday) with at least `minMinutes` of focus. */
export function streak(perDay: { date: ISODate; minutes: number }[], minMinutes = 1): number {
  const byDate = new Map(perDay.map((d) => [d.date, d.minutes]));
  const last = perDay[perDay.length - 1];
  if (!last) return 0;
  let day = (byDate.get(last.date) ?? 0) >= minMinutes ? last.date : addDays(last.date, -1);
  let n = 0;
  while ((byDate.get(day) ?? 0) >= minMinutes) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/* ------------------------------------------------------------------ */
/* Exam readiness                                                       */
/* ------------------------------------------------------------------ */

export interface ReadinessInput {
  daysLeft: number;
  /** Focus minutes on the course since preparation started (or in the last 30 days). */
  studiedMinutes: number;
  /** Planned preparation target for this exam, in minutes. */
  targetMinutes: number;
  /** Planned but not yet done study minutes before the exam. */
  plannedMinutes: number;
  /** Average concept mastery for the course (0–1), null when no evidence. */
  mastery: number | null;
  /** Latest practice score for the course (0–1), null when none. */
  practice: number | null;
  /** Flashcards of the course due now. */
  dueCards: number;
  openMistakes: number;
}

export interface Readiness {
  score: number | null;
  label: "not enough data" | "at risk" | "getting there" | "on track" | "well prepared";
  factors: { name: string; value: string; weight: number; ratio: number | null; contribution: number | null }[];
  advice: string[];
}

/**
 * Explained readiness estimate (not a prediction of the grade). Combines how
 * much of the planned preparation is done or scheduled, evidence of mastery,
 * and practice results; open mistakes and overdue flashcards produce advice.
 */
export function examReadiness(r: ReadinessInput): Readiness {
  const prepDone = r.targetMinutes > 0 ? Math.min(1, r.studiedMinutes / r.targetMinutes) : null;
  const prepCovered = r.targetMinutes > 0 ? Math.min(1, (r.studiedMinutes + r.plannedMinutes) / r.targetMinutes) : null;
  const parts: { name: string; value: string; weight: number; v: number | null }[] = [
    { name: "Preparation done", value: prepDone == null ? "—" : `${Math.round(r.studiedMinutes / 60)} of ${Math.round(r.targetMinutes / 60)} h`, weight: 0.35, v: prepDone },
    { name: "Concept mastery", value: r.mastery == null ? "no evidence" : `${Math.round(r.mastery * 100)}%`, weight: 0.35, v: r.mastery },
    { name: "Latest practice", value: r.practice == null ? "none yet" : `${Math.round(r.practice * 100)}%`, weight: 0.3, v: r.practice },
  ];
  const known = parts.filter((p) => p.v != null);
  const wsum = known.reduce((s, p) => s + p.weight, 0);
  const score = known.length >= 2 || (known.length === 1 && known[0]!.name !== "Preparation done") ? known.reduce((s, p) => s + p.weight * p.v!, 0) / wsum : null;
  const factors = parts.map((p) => ({ name: p.name, value: p.value, weight: p.weight, ratio: p.v, contribution: p.v == null || !wsum ? null : (p.weight * p.v) / wsum }));
  const label: Readiness["label"] = score == null ? "not enough data" : score >= 0.85 ? "well prepared" : score >= 0.7 ? "on track" : score >= 0.5 ? "getting there" : "at risk";
  const advice: string[] = [];
  if (prepCovered != null && prepCovered < 1) advice.push(`Plan ${Math.round(((1 - prepCovered) * r.targetMinutes) / 60 * 10) / 10} more hours before the exam.`);
  if (r.mastery == null && r.practice == null) advice.push("Do a practice set or review flashcards so readiness can be measured.");
  if (r.practice != null && r.practice < 0.6) advice.push("Your latest practice score is below 60% — redo the questions you missed.");
  if (r.dueCards > 0) advice.push(`Review ${r.dueCards} due flashcard${r.dueCards === 1 ? "" : "s"}.`);
  if (r.openMistakes > 0) advice.push(`Go through ${r.openMistakes} open mistake${r.openMistakes === 1 ? "" : "s"} in your journal.`);
  if (r.daysLeft <= 2 && score != null && score < 0.7) advice.push("With little time left, focus on the highest-weight topics and past papers.");
  return { score, label, factors, advice };
}

/**
 * Revision plan: one entry per day until the exam, weakest concepts first,
 * cycling through concepts so each is revisited (spaced), with the last day
 * reserved for a mock exam and light review.
 */
export function revisionPlan(today: ISODate, examDate: ISODate, concepts: { name: string; mastery: number | null }[]): { date: ISODate; focus: string[] }[] {
  const days = daysBetween(today, examDate);
  if (days <= 0) return [];
  const order = [...concepts].sort((a, b) => (a.mastery ?? -1) - (b.mastery ?? -1) || a.name.localeCompare(b.name)).map((c) => c.name);
  const plan: { date: ISODate; focus: string[] }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    if (i === days - 1 && days > 1) {
      plan.push({ date, focus: ["Mock exam under timed conditions", "Light review of mistakes"] });
      continue;
    }
    if (!order.length) {
      plan.push({ date, focus: ["Review notes and past papers"] });
      continue;
    }
    const perDay = Math.max(1, Math.ceil(order.length / Math.max(1, days - 1)));
    const focus = Array.from({ length: Math.min(perDay, order.length) }, (_, k) => order[(i * perDay + k) % order.length]!);
    plan.push({ date, focus });
  }
  return plan;
}

/* ------------------------------------------------------------------ */
/* Notifications                                                        */
/* ------------------------------------------------------------------ */

export interface NotificationDraft {
  kind: NotificationKind;
  title: string;
  body: string | null;
  href: string;
  dedupe_key: string;
}

export interface NotificationSources {
  today: ISODate;
  tasks: { id: string; title: string; due_date: string | null; done: boolean; course?: string | null }[];
  exams: { id: string; name: string; course: string; course_id: string; due_date: string }[];
  dueCards: number;
  attendanceWarnings: { course_id: string; course: string; message: string }[];
  plannedToday: number;
}

/**
 * Notifications derived from the student's data. Each has a dedupe key, so
 * regenerating them is idempotent and dismissed ones never come back.
 */
export function deriveNotifications(src: NotificationSources, opts: { deadlineDays?: number; examDays?: number } = {}): NotificationDraft[] {
  const deadlineDays = opts.deadlineDays ?? 1;
  const examDays = opts.examDays ?? 3;
  const out: NotificationDraft[] = [];
  for (const t of src.tasks) {
    if (t.done || !t.due_date) continue;
    const d = daysBetween(src.today, t.due_date);
    if (d < 0) out.push({ kind: "overdue", title: `Overdue: ${t.title}`, body: `Was due ${-d} day${d === -1 ? "" : "s"} ago${t.course ? ` · ${t.course}` : ""}.`, href: `/tasks?task=${t.id}`, dedupe_key: `overdue:${t.id}:${t.due_date}` });
    else if (d <= deadlineDays) out.push({ kind: "deadline", title: d === 0 ? `Due today: ${t.title}` : `Due tomorrow: ${t.title}`, body: t.course ?? null, href: `/tasks?task=${t.id}`, dedupe_key: `deadline:${t.id}:${t.due_date}` });
  }
  for (const e of src.exams) {
    const d = daysBetween(src.today, e.due_date);
    if (d < 0 || d > examDays) continue;
    out.push({ kind: "exam", title: d === 0 ? `Exam today: ${e.name}` : `${e.name} in ${d} day${d === 1 ? "" : "s"}`, body: e.course, href: `/exams?exam=${e.id}`, dedupe_key: `exam:${e.id}:${e.due_date}:${d <= 1 ? "1d" : `${examDays}d`}` });
  }
  if (src.dueCards > 0) out.push({ kind: "review", title: `${src.dueCards} flashcard${src.dueCards === 1 ? "" : "s"} due`, body: "A short review now keeps them fresh.", href: "/flashcards/review", dedupe_key: `review:${src.today}` });
  for (const a of src.attendanceWarnings) out.push({ kind: "attendance", title: `Attendance: ${a.course}`, body: a.message, href: `/courses/${a.course_id}?tab=attendance`, dedupe_key: `attendance:${a.course_id}:${startOfIsoWeek(src.today)}` });
  if (src.plannedToday > 0) out.push({ kind: "plan", title: `${src.plannedToday} study block${src.plannedToday === 1 ? "" : "s"} planned today`, body: null, href: "/planner", dedupe_key: `plan:${src.today}` });
  return out;
}
