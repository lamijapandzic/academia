"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Coffee, Flame, Hourglass, Pause, Play, Square, Zap } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/input";
import { CourseDot } from "@/components/academic/course-dot";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage, useEntities } from "@/lib/data/hooks";
import { focusedSeconds, minutesPerDay, nextPhase, phaseMinutes, POMODORO, streak, type Phase } from "@/lib/domain/productivity";
import { isDone } from "@/lib/domain/tasks";
import { formatDuration } from "@/lib/domain/time";
import type { FocusSession } from "@/lib/domain/types";
import { formatRelative } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

type Mode = FocusSession["mode"];
interface TimerState {
  mode: Mode;
  phase: Phase;
  completedFocus: number;
  startedAt: number;
  pauses: { start: number; end: number | null }[];
  interruptions: number;
  courseId: string | null;
  taskId: string | null;
  sessionId: string | null;
}

const STORAGE_KEY = "academia:focus-timer";
const DEEP_WORK_MINUTES = 90;

function loadTimer(): TimerState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as TimerState) : null;
  } catch {
    return null;
  }
}
function saveTimer(t: TimerState | null) {
  try {
    if (t) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(t));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage may be unavailable (private mode); the timer still works for this page view.
  }
}
const nowMs = () => Date.now();

/** Focus timer: pomodoro, deep work or stopwatch. Focus time is saved automatically and feeds analytics and exam readiness. */
export function FocusRoom() {
  const ws = useWorkspace();
  const repo = useRepository();
  const qc = useQueryClient();
  const params = useSearchParams();
  const tasks = useEntities("tasks");
  const sessions = useEntities("study_sessions");
  const focus = useEntities("focus_sessions");
  const linked = sessions.data?.find((s) => s.id === params.get("session"));

  const [timer, setTimer] = React.useState<TimerState | null>(null);
  const [tick, setTick] = React.useState(0);
  const [mode, setMode] = React.useState<Mode>("pomodoro");
  const [courseId, setCourseId] = React.useState<string>("none");
  const [taskId, setTaskId] = React.useState<string>("none");
  const [notes, setNotes] = React.useState("");

  // Restore a running timer after a reload, and preselect a linked planner block.
  React.useEffect(() => {
    const saved = loadTimer();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage after mount (not available during SSR)
    if (saved) setTimer(saved);
  }, []);
  React.useEffect(() => {
    if (!linked || timer) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preselect from the linked study block once it loads
    setCourseId(linked.course_id ?? "none");
    setTaskId(linked.task_id ?? "none");
  }, [linked, timer]);
  React.useEffect(() => saveTimer(timer), [timer]);
  React.useEffect(() => {
    if (!timer) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [timer]);

  const now = timer ? nowMs() + tick * 0 : 0;
  const paused = Boolean(timer?.pauses.some((p) => p.end == null));
  const elapsed = timer ? focusedSeconds(timer.startedAt, now, timer.pauses) : 0;
  const target = timer ? (timer.mode === "pomodoro" ? phaseMinutes(timer.phase) * 60 : timer.mode === "deep_work" ? DEEP_WORK_MINUTES * 60 : null) : null;
  const remaining = target != null ? Math.max(0, target - elapsed) : null;

  const saveFocus = React.useCallback(
    async (t: TimerState, seconds: number, extraNotes?: string) => {
      if (t.phase !== "focus" || seconds < 60) return;
      try {
        await repo.create("focus_sessions", {
          mode: t.mode,
          course_id: t.courseId,
          task_id: t.taskId,
          study_session_id: t.sessionId,
          started_at: new Date(t.startedAt).toISOString(),
          ended_at: new Date().toISOString(),
          focus_minutes: Math.round((seconds / 60) * 100) / 100,
          interruptions: t.interruptions,
          notes: extraNotes || null,
        });
        if (t.sessionId) await repo.update("study_sessions", t.sessionId, { status: "done" }).catch(() => undefined);
        await Promise.all([qc.invalidateQueries({ queryKey: entityKey("focus_sessions") }), qc.invalidateQueries({ queryKey: entityKey("study_sessions") })]);
        toast.success(`${Math.round(seconds / 60)} focused minutes saved`);
      } catch (e) {
        toast.error(errorMessage(e));
      }
    },
    [repo, qc],
  );

  // Phase complete: save focus time, notify, move to the next phase.
  React.useEffect(() => {
    if (!timer || remaining !== 0 || paused) return;
    const done = timer;
    void saveFocus(done, target ?? elapsed);
    if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification(done.phase === "focus" ? "Focus block done — take a break" : "Break over — back to focus");
    if (done.mode === "pomodoro") {
      const completed = done.phase === "focus" ? done.completedFocus + 1 : done.completedFocus;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- advancing the timer when its countdown reaches zero
      setTimer({ ...done, phase: nextPhase(done.phase, completed), completedFocus: completed, startedAt: nowMs(), pauses: [], interruptions: 0 });
    } else setTimer(null);
  }, [remaining, timer, paused, saveFocus, target, elapsed]);

  const start = () => {
    const t: TimerState = { mode, phase: "focus", completedFocus: 0, startedAt: nowMs(), pauses: [], interruptions: 0, courseId: courseId === "none" ? null : courseId, taskId: taskId === "none" ? null : taskId, sessionId: linked?.id ?? null };
    setTimer(t);
    if (typeof Notification !== "undefined" && Notification.permission === "default" && ws.preferences?.notification_settings?.browser) void Notification.requestPermission();
  };
  const pause = () => setTimer((t) => (t ? { ...t, pauses: [...t.pauses, { start: nowMs(), end: null }] } : t));
  const resume = () => setTimer((t) => (t ? { ...t, pauses: t.pauses.map((p) => (p.end == null ? { ...p, end: nowMs() } : p)) } : t));
  const stop = async () => {
    if (!timer) return;
    const t = timer;
    setTimer(null);
    await saveFocus(t, elapsed, notes);
    setNotes("");
  };

  const perDay = minutesPerDay(focus.data ?? [], ws.clock.date, 30);
  const todayMinutes = perDay[perDay.length - 1]?.minutes ?? 0;
  const recent = [...(focus.data ?? [])].sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, 8);
  const openTasks = (tasks.data ?? []).filter((t) => !isDone(t) && (courseId === "none" || t.course_id === courseId));
  const display = remaining ?? elapsed;
  const mm = Math.floor(display / 60);
  const ss = display % 60;
  const course = ws.courses.find((c) => c.id === (timer?.courseId ?? (courseId === "none" ? null : courseId)));

  return (
    <div className="grid gap-6">
      <PageHeader title="Focus Room" description="Pomodoro, deep-work or stopwatch sessions. Focused time is saved automatically and counts toward analytics and exam readiness." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-label="Timer" className={cn("grid justify-items-center gap-5 rounded-xl border border-border p-8", timer?.phase === "focus" ? "bg-surface" : timer ? "bg-success/10" : "bg-surface")}>
          {timer ? (
            <Badge variant={timer.phase === "focus" ? "primary" : "success"}>
              {timer.phase === "focus" ? <Zap className="size-3" /> : <Coffee className="size-3" />} {timer.phase === "focus" ? (timer.mode === "deep_work" ? "Deep work" : timer.mode === "stopwatch" ? "Stopwatch" : `Focus ${timer.completedFocus + 1}`) : timer.phase === "long_break" ? "Long break" : "Short break"}
            </Badge>
          ) : null}
          <p className="font-mono text-[64px] leading-none font-medium tabular" role="timer" aria-live="off" aria-label={`${mm} minutes ${ss} seconds ${remaining != null ? "remaining" : "elapsed"}`}>
            {String(mm).padStart(2, "0")}:{String(ss).padStart(2, "0")}
          </p>
          {course ? (
            <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <CourseDot color={course.color} /> {course.name}
              {linked ? ` · ${linked.title}` : ""}
            </p>
          ) : null}
          {!timer ? (
            <div className="grid w-full max-w-md gap-4">
              <div role="radiogroup" aria-label="Mode" className="grid grid-cols-3 gap-2">
                {(
                  [
                    ["pomodoro", `Pomodoro ${POMODORO.focus}/${POMODORO.shortBreak}`],
                    ["deep_work", `Deep work ${DEEP_WORK_MINUTES}`],
                    ["stopwatch", "Stopwatch"],
                  ] as const
                ).map(([m, label]) => (
                  <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={cn("rounded-lg border px-2 py-2 text-[13px]", mode === m ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-hover")}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id="fc-course" label="Course" optional>
                  <Select value={courseId} onValueChange={(v) => (setCourseId(v), setTaskId("none"))}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No course</SelectItem>
                      {ws.courses.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field id="fc-task" label="Task" optional>
                  <Select value={taskId} onValueChange={setTaskId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {openTasks.slice(0, 50).map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Button size="lg" onClick={start}>
                <Play /> Start
              </Button>
            </div>
          ) : (
            <div className="grid w-full max-w-md gap-3">
              <div className="flex justify-center gap-2">
                {paused ? (
                  <Button size="lg" onClick={resume}>
                    <Play /> Resume
                  </Button>
                ) : (
                  <Button size="lg" variant="secondary" onClick={pause}>
                    <Pause /> Pause
                  </Button>
                )}
                {timer.phase === "focus" ? (
                  <Button size="lg" variant="secondary" onClick={() => setTimer((t) => (t ? { ...t, interruptions: t.interruptions + 1 } : t))}>
                    Interrupted ({timer.interruptions})
                  </Button>
                ) : (
                  <Button size="lg" variant="secondary" onClick={() => setTimer((t) => (t ? { ...t, phase: "focus", startedAt: nowMs(), pauses: [] } : t))}>
                    Skip break
                  </Button>
                )}
                <Button size="lg" variant="ghost" onClick={() => void stop()}>
                  <Square /> {timer.phase === "focus" ? "Finish" : "End"}
                </Button>
              </div>
              {timer.phase === "focus" ? (
                <Field id="fc-notes" label="Notes for this session" optional>
                  <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} />
                </Field>
              ) : null}
            </div>
          )}
        </section>

        <aside className="grid content-start gap-4" aria-label="Focus stats">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border border-border bg-surface px-3 py-2.5">
              <p className="text-[11.5px] text-muted-foreground">Today</p>
              <p className="font-mono text-[18px] tabular">{formatDuration(todayMinutes)}</p>
            </div>
            <div className="rounded-lg border border-border bg-surface px-3 py-2.5">
              <p className="flex items-center gap-1 text-[11.5px] text-muted-foreground">
                <Flame className="size-3" /> Streak
              </p>
              <p className="font-mono text-[18px] tabular">
                {streak(perDay, 15)} day{streak(perDay, 15) === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <section className="grid gap-2" aria-labelledby="recent-h">
            <h2 id="recent-h" className="text-[13px] font-medium">
              Recent sessions
            </h2>
            {recent.length ? (
              <ul className="grid gap-1.5">
                {recent.map((f) => {
                  const c = ws.courses.find((x) => x.id === f.course_id);
                  return (
                    <li key={f.id} className="flex items-center gap-2 text-[12.5px]">
                      {c ? <CourseDot color={c.color} /> : <Hourglass className="size-3 text-subtle-foreground" />}
                      <span className="min-w-0 flex-1 truncate">{c?.name ?? "No course"}</span>
                      <span className="font-mono tabular">{Math.round(f.focus_minutes)} min</span>
                      <span className="w-20 text-right text-muted-foreground">{formatRelative(f.started_at)}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted-foreground">No sessions yet.</p>
            )}
            <Link href="/analytics" className="text-[12.5px] text-primary hover:underline">
              See analytics
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
