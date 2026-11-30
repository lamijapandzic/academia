"use client";

import * as React from "react";
import { useEntities } from "@/lib/data/hooks";
import { buildAgenda } from "@/lib/domain/calendar";
import { buildQueue } from "@/lib/domain/fsrs";
import { conceptMastery } from "@/lib/domain/learning-insights";
import { examPrepMinutes, type Busy, type Demand } from "@/lib/domain/planner";
import { examReadiness, type Readiness } from "@/lib/domain/productivity";
import { isDone } from "@/lib/domain/tasks";
import { addDays, timeToMinutes } from "@/lib/domain/time";
import { upcomingExams, type UpcomingExam } from "@/lib/domain/upcoming";
import type { ISODate } from "@/lib/domain/types";
import { useGradeBook } from "./use-grade-book";
import { useWorkspace } from "./use-workspace";

export interface ExamInsight extends UpcomingExam {
  /** Share of the course grade (%), from the grade engine. */
  weight: number | null;
  targetMinutes: number;
  studiedMinutes: number;
  plannedMinutes: number;
  mastery: number | null;
  readiness: Readiness;
  concepts: { name: string; mastery: number | null }[];
}

/**
 * Cross-module context for the planner, exam center, analytics, notifications
 * and the daily briefing. Everything is derived from stored data with the pure
 * functions in src/lib/domain.
 */
export function useStudyContext() {
  const ws = useWorkspace();
  const book = useGradeBook();
  const tasks = useEntities("tasks");
  const assessments = useEntities("assessments");
  const events = useEntities("calendar_events");
  const attendance = useEntities("attendance_records");
  const sessions = useEntities("study_sessions");
  const focus = useEntities("focus_sessions");
  const cards = useEntities("flashcards");
  const decks = useEntities("flashcard_decks");
  const nodes = useEntities("knowledge_nodes");
  const questions = useEntities("questions");
  const qa = useEntities("question_attempts");
  const attempts = useEntities("test_attempts");
  const sets = useEntities("practice_sets");
  const mistakes = useEntities("mistakes");
  const prefs = ws.preferences;
  const today = ws.clock.date;

  const loading = [tasks, assessments, events, attendance, sessions, focus, cards, nodes, questions, qa, attempts, mistakes].some((q) => q.isPending) || book.isLoading || ws.isLoading;

  return React.useMemo(() => {
    const settings = prefs?.planner_settings ?? {};
    const now = new Date(`${today}T12:00:00`);
    const attemptAt = new Map((attempts.data ?? []).map((a) => [a.id, a.finished_at ?? a.started_at]));
    const evidence = {
      cards: cards.data ?? [],
      questions: questions.data ?? [],
      attempts: (qa.data ?? []).map((r) => ({ ...r, at: attemptAt.get(r.attempt_id) ?? r.created_at })),
      mistakes: mistakes.data ?? [],
    };
    const masteryByNode = new Map((nodes.data ?? []).map((n) => [n.id, conceptMastery(n.id, evidence, now)]));
    const courseMastery = (courseId: string) => {
      const vals = (nodes.data ?? []).filter((n) => n.course_id === courseId).map((n) => masteryByNode.get(n.id)?.score).filter((v): v is number => v != null);
      return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    };
    const latestPractice = (courseId: string) => {
      const setIds = new Set((sets.data ?? []).filter((x) => x.course_id === courseId).map((x) => x.id));
      const last = (attempts.data ?? []).filter((a) => a.finished_at && a.max_points && setIds.has(a.set_id)).sort((a, b) => b.finished_at!.localeCompare(a.finished_at!))[0];
      return last ? (last.score_points ?? 0) / last.max_points! : null;
    };

    const focusSince = (courseId: string, from: ISODate) => (focus.data ?? []).filter((f) => f.course_id === courseId && f.started_at.slice(0, 10) >= from).reduce((s, f) => s + f.focus_minutes, 0);
    const minutesOf = (s: { start_time: string; end_time: string }) => timeToMinutes(s.end_time) - timeToMinutes(s.start_time);
    const planned = (sessions.data ?? []).filter((s) => s.status === "planned");

    const exams: ExamInsight[] = upcomingExams(assessments.data ?? [], ws.courses, today, ws.currentSemester?.id ?? null, 60).map((e) => {
      const summary = book.summaryFor(e.course.id);
      const res = summary?.grade.assessments.find((a) => a.id === e.assessment.id);
      const weight = res && summary?.grade.total_weight ? (res.effective_weight / summary.grade.total_weight) * 100 : null;
      const targetMinutes = examPrepMinutes(weight, settings);
      const studiedMinutes = focusSince(e.course.id, addDays(e.assessment.due_date!, -30));
      const plannedMinutes = planned.filter((s) => s.assessment_id === e.assessment.id && s.session_date < e.assessment.due_date!).reduce((s, x) => s + minutesOf(x), 0);
      const mastery = courseMastery(e.course.id);
      const dueCards = buildQueue(
        (cards.data ?? []).filter((c) => c.state !== "new" && (decks.data ?? []).some((d) => d.id === c.deck_id && d.course_id === e.course.id)),
        new Date(),
        { newLimit: 0, newIntroducedToday: 0 },
      ).length;
      const openMistakes = (mistakes.data ?? []).filter((m) => m.course_id === e.course.id && !m.resolved_at).length;
      const concepts = (nodes.data ?? []).filter((n) => n.course_id === e.course.id).map((n) => ({ name: n.name, mastery: masteryByNode.get(n.id)?.score ?? null }));
      return {
        ...e,
        weight,
        targetMinutes,
        studiedMinutes,
        plannedMinutes,
        mastery,
        concepts,
        readiness: examReadiness({ daysLeft: e.days, studiedMinutes, targetMinutes, plannedMinutes, mastery, practice: latestPractice(e.course.id), dueCards, openMistakes }),
      };
    });

    /** Busy time for the planner: timed calendar items (classes, events, timed tasks/exams) and planned sessions. */
    const busy = (from: ISODate, to: ISODate): Busy[] => {
      const agenda = buildAgenda(
        { events: events.data ?? [], schedules: ws.allSchedules, courses: ws.courses, semesters: ws.semesters, assessments: assessments.data ?? [], tasks: tasks.data ?? [], attendance: attendance.data ?? [] },
        from,
        to,
      );
      return [
        ...agenda.filter((i) => !i.all_day && !i.cancelled && i.start_minutes != null && i.end_minutes != null).map((i) => ({ date: i.date, start: i.start_minutes!, end: i.end_minutes! })),
        ...planned.filter((s) => s.session_date >= from && s.session_date <= to).map((s) => ({ date: s.session_date, start: timeToMinutes(s.start_time), end: timeToMinutes(s.end_time) })),
      ];
    };

    /** What still needs study time: open tasks with deadlines, and exam preparation not yet planned or done. */
    const demands = (): Demand[] => {
      const out: Demand[] = [];
      for (const t of tasks.data ?? []) {
        if (isDone(t) || !t.due_date || t.due_date < today) continue;
        const already = planned.filter((s) => s.task_id === t.id).reduce((s, x) => s + minutesOf(x), 0);
        const need = Math.max(0, (t.estimated_minutes ?? 60) - (t.actual_minutes ?? 0) - already);
        if (need > 0)
          out.push({ key: `task:${t.id}`, title: t.title, kind: "task", course_id: t.course_id, task_id: t.id, assessment_id: null, deadline: t.due_date, deadlineMinutes: t.due_time ? timeToMinutes(t.due_time) : null, minutes: need, priority: { urgent: 4, high: 3, medium: 2, low: 1 }[t.priority] ?? 2 });
      }
      for (const e of exams) {
        const need = Math.max(0, e.targetMinutes - e.studiedMinutes - e.plannedMinutes);
        if (need > 0 && e.days >= 1)
          out.push({ key: `exam:${e.assessment.id}`, title: `Prepare: ${e.assessment.name}`, kind: "exam", course_id: e.course.id, task_id: null, assessment_id: e.assessment.id, deadline: addDays(e.assessment.due_date!, -1), deadlineMinutes: null, minutes: need, priority: 3 });
      }
      return out;
    };

    return { loading, today, settings, exams, busy, demands, masteryByNode, focus: focus.data ?? [], sessions: sessions.data ?? [], planned };
  }, [prefs, today, sets.data, attempts.data, cards.data, decks.data, questions.data, qa.data, mistakes.data, nodes.data, focus.data, sessions.data, assessments.data, ws.courses, ws.currentSemester?.id, ws.allSchedules, ws.semesters, book, events.data, tasks.data, attendance.data, loading]);
}
