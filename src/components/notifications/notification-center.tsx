"use client";

import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, BookOpen, CalendarClock, CheckCheck, Layers, ListTodo, Route, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip } from "@/components/ui/tooltip";
import { useRepository } from "@/lib/data/provider";
import { entityKey, useEntities, useEntityMutations } from "@/lib/data/hooks";
import { buildQueue } from "@/lib/domain/fsrs";
import { deriveNotifications } from "@/lib/domain/productivity";
import { isDone } from "@/lib/domain/tasks";
import type { NotificationKind } from "@/lib/domain/types";
import { formatRelative } from "@/lib/format";
import { useAttendanceData } from "@/components/attendance/attendance";
import { useStudyContext } from "@/lib/workspace/use-study-context";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

const ICON: Record<NotificationKind, React.ComponentType<{ className?: string }>> = {
  deadline: CalendarClock,
  overdue: TriangleAlert,
  exam: BookOpen,
  review: Layers,
  attendance: ListTodo,
  plan: Route,
  briefing: Bell,
  system: Bell,
};

/**
 * Creates notifications derived from the student's data (deadlines, exams,
 * due reviews, attendance, today's plan). Idempotent: each has a dedupe key,
 * so dismissed or read ones are never recreated. Optionally mirrors new ones
 * as browser notifications when the student allowed it.
 */
export function useNotificationSync() {
  const ws = useWorkspace();
  const repo = useRepository();
  const qc = useQueryClient();
  const ctx = useStudyContext();
  const tasks = useEntities("tasks");
  const cards = useEntities("flashcards");
  const existing = useEntities("notifications");
  const attendance = useAttendanceData();
  const ran = React.useRef<string | null>(null);
  const settings = ws.preferences?.notification_settings ?? {};

  React.useEffect(() => {
    if (settings.enabled === false || ctx.loading || tasks.isPending || cards.isPending || existing.isPending || attendance.loading) return;
    const runKey = `${ws.clock.date}:${tasks.data?.length}:${ctx.exams.length}:${ctx.planned.length}`;
    if (ran.current === runKey) return;
    ran.current = runKey;
    const drafts = deriveNotifications(
      {
        today: ws.clock.date,
        tasks: (tasks.data ?? []).map((t) => ({ id: t.id, title: t.title, due_date: t.due_date, done: isDone(t), course: ws.courses.find((c) => c.id === t.course_id)?.name ?? null })),
        exams: ctx.exams.map((e) => ({ id: e.assessment.id, name: e.assessment.name, course: e.course.name, course_id: e.course.id, due_date: e.assessment.due_date! })),
        dueCards: buildQueue((cards.data ?? []).filter((c) => c.state !== "new"), new Date(), { newLimit: 0, newIntroducedToday: 0 }).length,
        attendanceWarnings: attendance.data
          .filter((a) => a.stats.status === "warning" || a.stats.status === "exceeded")
          .map((a) => ({ course_id: a.course.id, course: a.course.name, message: a.stats.status === "exceeded" ? "You've passed the attendance limit." : "You're close to the attendance limit." })),
        plannedToday: ctx.planned.filter((s) => s.session_date === ws.clock.date).length,
      },
      { deadlineDays: settings.deadline_days ?? 1, examDays: settings.exam_days ?? 3 },
    );
    const have = new Set((existing.data ?? []).map((n) => n.dedupe_key));
    const fresh = drafts.filter((d) => !have.has(d.dedupe_key));
    if (!fresh.length) return;
    void repo
      .createMany("notifications", fresh)
      .then(async () => {
        await qc.invalidateQueries({ queryKey: entityKey("notifications") });
        if (settings.browser && typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
          for (const n of fresh.slice(0, 3)) new Notification(n.title, { body: n.body ?? undefined, tag: n.dedupe_key });
        }
      })
      .catch(() => undefined);
  }, [settings.enabled, settings.browser, settings.deadline_days, settings.exam_days, ctx.loading, ctx.exams, ctx.planned, tasks.isPending, tasks.data, cards.isPending, cards.data, existing.isPending, existing.data, attendance.loading, attendance.data, ws.clock.date, ws.courses, repo, qc]);
}

export function NotificationCenter() {
  useNotificationSync();
  const list = useEntities("notifications");
  const m = useEntityMutations("notifications");
  const repo = useRepository();
  const qc = useQueryClient();
  const items = [...(list.data ?? [])].sort((a, b) => Number(Boolean(a.read_at)) - Number(Boolean(b.read_at)) || b.created_at.localeCompare(a.created_at)).slice(0, 30);
  const unread = (list.data ?? []).filter((n) => !n.read_at).length;

  const markAll = async () => {
    const now = new Date().toISOString();
    for (const n of (list.data ?? []).filter((x) => !x.read_at)) await repo.update("notifications", n.id, { read_at: now });
    await qc.invalidateQueries({ queryKey: entityKey("notifications") });
  };

  return (
    <Popover>
      <Tooltip content="Notifications" side="top">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-xs" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative">
            <Bell />
            {unread ? <span className="absolute top-0.5 right-0.5 size-2 rounded-full bg-danger" aria-hidden /> : null}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent side="top" align="start" className="w-[340px] p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <p className="text-[13px] font-medium">Notifications</p>
          {unread ? (
            <Button variant="ghost" size="sm" onClick={() => void markAll()}>
              <CheckCheck /> Mark all read
            </Button>
          ) : null}
        </div>
        {!items.length ? (
          <EmptyState compact icon={Bell} title="You're all caught up" description="Deadlines, exams, due reviews and attendance warnings appear here." />
        ) : (
          <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto" aria-label="Notifications">
            {items.map((n) => {
              const Icon = ICON[n.kind];
              return (
                <li key={n.id} className={cn("flex items-start gap-2.5 px-3 py-2.5", !n.read_at && "bg-primary-soft/40")}>
                  <Icon className={cn("mt-0.5 size-4 shrink-0", n.kind === "overdue" ? "text-danger" : "text-muted-foreground")} />
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    {n.href ? (
                      <Link href={n.href} onClick={() => !n.read_at && m.update.mutate({ id: n.id, patch: { read_at: new Date().toISOString() } })} className="text-[13px] font-medium hover:underline">
                        {n.title}
                      </Link>
                    ) : (
                      <p className="text-[13px] font-medium">{n.title}</p>
                    )}
                    {n.body ? <p className="text-[12px] text-muted-foreground">{n.body}</p> : null}
                    <p className="text-[11px] text-subtle-foreground">{formatRelative(n.created_at)}</p>
                  </div>
                  {!n.read_at ? (
                    <Button variant="ghost" size="icon-xs" aria-label={`Mark “${n.title}” as read`} onClick={() => m.update.mutate({ id: n.id, patch: { read_at: new Date().toISOString() } })}>
                      <CheckCheck />
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        <div className="border-t border-border px-3 py-2 text-[11.5px]">
          <Link href="/settings?tab=data" className="text-muted-foreground hover:text-foreground hover:underline">
            Notification settings
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}

