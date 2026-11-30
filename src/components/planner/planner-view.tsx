"use client";

import * as React from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bot, Check, CircleSlash, Hourglass, Loader2, MoreHorizontal, Plus, Route, Settings2, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseDot } from "@/components/academic/course-dot";
import { useAiReady } from "@/components/ai/tutor-chat";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage, useEntities, useEntityMutations, useUpdatePreferences } from "@/lib/data/hooks";
import { adviceWithAi } from "@/lib/ai/client";
import type { Advice } from "@/lib/domain/briefing";
import { formatClock, plannerSettings, planStudy, type PlanResult } from "@/lib/domain/planner";
import { addDays, formatDuration, timeToMinutes, weekdayName, isoWeekday } from "@/lib/domain/time";
import type { PlannerSettings, StudySession } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { isDone } from "@/lib/domain/tasks";
import { useStudyContext } from "@/lib/workspace/use-study-context";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

const HORIZON = 14;

export function PlannerView() {
  const ws = useWorkspace();
  const ctx = useStudyContext();
  const repo = useRepository();
  const qc = useQueryClient();
  const m = useEntityMutations("study_sessions");
  const [proposal, setProposal] = React.useState<PlanResult | null>(null);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const [clearing, setClearing] = React.useState(false);
  const today = ws.clock.date;
  const end = addDays(today, HORIZON - 1);
  const upcoming = ctx.sessions.filter((s) => s.session_date >= today && s.session_date <= end).sort((a, b) => a.session_date.localeCompare(b.session_date) || a.start_time.localeCompare(b.start_time));
  const days = Array.from({ length: HORIZON }, (_, i) => addDays(today, i));
  const course = (id: string | null) => ws.courses.find((c) => c.id === id);

  const generate = () => {
    const existing = new Map<string, number>();
    for (const s of ctx.planned) if (s.session_date >= today) existing.set(s.session_date, (existing.get(s.session_date) ?? 0) + timeToMinutes(s.end_time) - timeToMinutes(s.start_time));
    const result = planStudy({ today, nowMinutes: ws.clock.minutes, horizonDays: HORIZON, settings: ctx.settings, busy: ctx.busy(today, end), demands: ctx.demands(), existingMinutesByDay: existing });
    setProposal(result);
  };

  const planned = upcoming.filter((s) => s.status === "planned");
  const futurePlanner = ctx.sessions.filter((s) => s.source === "planner" && s.status === "planned" && s.session_date >= today);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Study Planner"
        description="Plans study blocks around your classes and events, before each deadline, within your daily limit. You review every proposal before anything is added."
        actions={
          <>
            <Button variant="secondary" onClick={() => setSettingsOpen(true)}>
              <Settings2 /> Settings
            </Button>
            <Button variant="secondary" onClick={() => setAdding(true)}>
              <Plus /> Add block
            </Button>
            <Button onClick={generate} disabled={ctx.loading}>
              <Route /> Plan the next two weeks
            </Button>
          </>
        }
      />

      <section className="grid gap-3 sm:grid-cols-3" aria-label="Summary">
        <SummaryStat label="Planned (14 days)" value={formatDuration(planned.reduce((s, x) => s + timeToMinutes(x.end_time) - timeToMinutes(x.start_time), 0))} />
        <SummaryStat label="Open work with deadlines" value={String(ctx.loading ? "…" : ctx.demands().length)} />
        <SummaryStat label="Exams in the next 60 days" value={String(ctx.exams.length)} />
      </section>

      {ctx.loading ? (
        <Skeleton className="h-64" />
      ) : !upcoming.length ? (
        <EmptyState icon={Route} title="Nothing planned yet" description="Let the planner propose study blocks for your deadlines and exams, or add a block yourself." action={<Button onClick={generate}>Plan the next two weeks</Button>} />
      ) : (
        <ol className="grid gap-4" aria-label="Plan">
          {days
            .filter((d) => upcoming.some((s) => s.session_date === d))
            .map((d) => (
              <li key={d} className="grid gap-2">
                <h2 className="text-[13px] font-medium">
                  {d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : weekdayName(isoWeekday(d))} <span className="font-normal text-muted-foreground">· {formatDate(d, { day: "numeric", month: "short" })}</span>
                </h2>
                <ul className="grid gap-1.5">
                  {upcoming
                    .filter((s) => s.session_date === d)
                    .map((s) => {
                      const c = course(s.course_id);
                      return (
                        <li key={s.id} className={cn("flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2.5", s.status !== "planned" && "opacity-80")}>
                          <span className="w-24 shrink-0 font-mono text-[12.5px] tabular">
                            {s.start_time}–{s.end_time}
                          </span>
                          {c ? <CourseDot color={c.color} className="h-6 w-[3px] rounded-full" /> : null}
                          <div className="min-w-0 flex-1">
                            <p className={cn("truncate text-[13.5px]", s.status === "skipped" && "line-through")}>{s.title}</p>
                            <p className="text-[11.5px] text-muted-foreground">
                              {c?.name ?? "No course"}
                              {s.source === "planner" ? " · planner" : ""}
                            </p>
                          </div>
                          {s.status === "done" ? <Badge variant="success">Done</Badge> : s.status === "skipped" ? <Badge variant="neutral">Skipped</Badge> : null}
                          {s.status === "planned" ? (
                            <Button asChild size="sm" variant="ghost">
                              <Link href={`/focus?session=${s.id}`}>
                                <Hourglass /> Focus
                              </Link>
                            </Button>
                          ) : null}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${s.title} at ${s.start_time}`}>
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => m.update.mutate({ id: s.id, patch: { status: "done" } })}>
                                <Check /> Mark done
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => m.update.mutate({ id: s.id, patch: { status: "skipped" } })}>
                                <CircleSlash /> Skip
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-danger" onSelect={() => m.remove.mutate(s.id)}>
                                <Trash2 /> Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </li>
                      );
                    })}
                </ul>
              </li>
            ))}
        </ol>
      )}

      {futurePlanner.length ? (
        <Button variant="ghost" size="sm" className="w-fit text-muted-foreground" onClick={() => setClearing(true)}>
          <Trash2 /> Remove {futurePlanner.length} upcoming planner block{futurePlanner.length === 1 ? "" : "s"}
        </Button>
      ) : null}

      <ProposalSheet
        proposal={proposal}
        onClose={() => setProposal(null)}
        onAccept={async (chosen) => {
          try {
            await repo.createMany(
              "study_sessions",
              chosen.map((s) => ({ title: s.title, course_id: s.course_id, task_id: s.task_id, assessment_id: s.assessment_id, session_date: s.date, start_time: formatClock(s.start), end_time: formatClock(s.end), source: "planner" as const })),
            );
            await qc.invalidateQueries({ queryKey: entityKey("study_sessions") });
            toast.success(`${chosen.length} study block${chosen.length === 1 ? "" : "s"} added`);
            setProposal(null);
          } catch (e) {
            toast.error(errorMessage(e));
          }
        }}
      />
      <PlannerSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <SessionDialog open={adding} onClose={() => setAdding(false)} />
      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        destructive
        title="Remove upcoming planner blocks?"
        description="Blocks you added yourself and blocks already done or skipped are kept."
        confirmLabel="Remove"
        onConfirm={async () => {
          for (const s of futurePlanner) await repo.remove("study_sessions", s.id);
          await qc.invalidateQueries({ queryKey: entityKey("study_sessions") });
        }}
      />
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-4 py-3">
      <p className="text-[11.5px] text-muted-foreground">{label}</p>
      <p className="font-mono text-[20px] font-medium tabular">{value}</p>
    </div>
  );
}

function ProposalSheet({ proposal, onClose, onAccept }: { proposal: PlanResult | null; onClose: () => void; onAccept: (s: PlanResult["sessions"]) => Promise<void> }) {
  const ws = useWorkspace();
  const repo = useRepository();
  const aiReady = useAiReady();
  const [excluded, setExcluded] = React.useState<Set<number>>(new Set());
  const [advice, setAdvice] = React.useState<Advice | "loading" | null>(null);
  const [busy, setBusy] = React.useState(false);
  const sessions = proposal?.sessions ?? [];
  const chosen = sessions.filter((_, i) => !excluded.has(i));
  const course = (id: string | null) => ws.courses.find((c) => c.id === id);

  const askAi = async () => {
    if (!proposal) return;
    setAdvice("loading");
    const facts = [
      `Today: ${ws.clock.date}`,
      ...proposal.sessions.map((s) => `Proposed: ${s.date} ${formatClock(s.start)}–${formatClock(s.end)} ${s.title}${course(s.course_id) ? ` (${course(s.course_id)!.name})` : ""}`),
      ...proposal.unmet.map((u) => `Not scheduled: ${u.demand.title}, ${u.missingMinutes} min missing, deadline ${u.demand.deadline}`),
    ].join("\n");
    try {
      const res = await adviceWithAi<Advice>({ kind: "plan", facts });
      setAdvice(res.data);
      await repo.create("ai_usage", { feature: "plan_advice", model: res.model || "unknown", input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens }).catch(() => undefined);
    } catch (e) {
      setAdvice(null);
      toast.error(errorMessage(e));
    }
  };

  return (
    <Sheet open={Boolean(proposal)} onOpenChange={(o) => (!o ? (onClose(), setExcluded(new Set()), setAdvice(null)) : undefined)}>
      <SheetContent className="w-[min(560px,100vw)]">
        <div className="grid gap-4 p-5">
          <div>
            <SheetTitle className="text-[16px] font-semibold">Proposed plan</SheetTitle>
            <SheetDescription className="text-[12.5px] text-muted-foreground">Untick any block you don&apos;t want. Nothing is added until you confirm.</SheetDescription>
          </div>
          {!sessions.length && !proposal?.unmet.length ? <p className="text-[13px] text-muted-foreground">Nothing to plan: no open deadlines or exam preparation within two weeks.</p> : null}
          {proposal?.unmet.length ? (
            <ul className="grid gap-1.5 rounded-lg border border-warning/40 bg-warning/10 p-3 text-[12.5px]" aria-label="Didn't fit">
              {proposal.unmet.map((u) => (
                <li key={u.demand.key}>
                  <AlertTriangle className="mr-1 inline size-3.5" aria-hidden /> <strong>{u.demand.title}</strong>: {formatDuration(u.missingMinutes)} didn&apos;t fit. {u.reason}
                </li>
              ))}
            </ul>
          ) : null}
          <ul className="grid max-h-[50vh] gap-1.5 overflow-y-auto" aria-label="Proposed blocks">
            {sessions.map((s, i) => (
              <li key={`${s.date}-${s.start}-${i}`} className="flex items-center gap-2.5 rounded-md border border-border px-2.5 py-2 text-[13px]">
                <Checkbox checked={!excluded.has(i)} onCheckedChange={(v) => setExcluded((ex) => { const n = new Set(ex); if (v === true) n.delete(i); else n.add(i); return n; })} aria-label={`Include ${s.title} on ${s.date} at ${formatClock(s.start)}`} />
                <span className="w-28 shrink-0 font-mono text-[12px] tabular">
                  {formatDate(s.date, { day: "numeric", month: "short" })} {formatClock(s.start)}
                </span>
                <span className="min-w-0 flex-1 truncate">{s.title}</span>
                <span className="font-mono text-[12px] text-muted-foreground tabular">{s.end - s.start} min</span>
              </li>
            ))}
          </ul>
          {aiReady && sessions.length ? (
            advice && advice !== "loading" ? (
              <div className="grid gap-1 rounded-lg border border-info/40 bg-info/10 p-3 text-[12.5px]">
                <p className="flex items-center gap-1.5 font-medium">
                  <Bot className="size-3.5" /> AI review: {advice.headline}
                </p>
                <ul className="list-disc pl-5">
                  {advice.points.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
                <p className="text-[11px] text-muted-foreground">Suggestions only — the plan above is unchanged.</p>
              </div>
            ) : (
              <Button variant="secondary" size="sm" className="w-fit" disabled={advice === "loading"} onClick={() => void askAi()}>
                {advice === "loading" ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Sparkles />} Ask AI to review this plan
              </Button>
            )
          ) : null}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              disabled={!chosen.length || busy}
              onClick={async () => {
                setBusy(true);
                await onAccept(chosen);
                setBusy(false);
                setExcluded(new Set());
                setAdvice(null);
              }}
            >
              Add {chosen.length} block{chosen.length === 1 ? "" : "s"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PlannerSettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Planner settings</DialogTitle>
          <DialogDescription>The planner only places study blocks inside these limits.</DialogDescription>
        </DialogHeader>
        {open ? <PlannerSettingsForm onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function PlannerSettingsForm({ onClose }: { onClose: () => void }) {
  const ws = useWorkspace();
  const update = useUpdatePreferences();
  const s = plannerSettings(ws.preferences?.planner_settings);
  const [v, setV] = React.useState<Required<PlannerSettings>>(s);
  const set = (patch: Partial<PlannerSettings>) => setV((x) => ({ ...x, ...patch }));
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (v.day_end <= v.day_start) {
          toast.error("The study window must end after it starts.");
          return;
        }
        update.mutate({ planner_settings: v }, { onSuccess: () => (toast.success("Planner settings saved"), onClose()) });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pl-start" label="Study from">
          <Input type="time" value={v.day_start} onChange={(e) => set({ day_start: e.target.value })} />
        </Field>
        <Field id="pl-end" label="Study until">
          <Input type="time" value={v.day_end} onChange={(e) => set({ day_end: e.target.value })} />
        </Field>
        <Field id="pl-max" label="Max study per day (minutes)">
          <Input type="number" min={30} max={720} step={15} value={v.max_daily_minutes} onChange={(e) => set({ max_daily_minutes: Number(e.target.value) })} className="tabular" />
        </Field>
        <Field id="pl-block" label="Block length (minutes)">
          <Select value={String(v.block_minutes)} onValueChange={(x) => set({ block_minutes: Number(x) })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {[25, 45, 50, 60, 90].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n} min
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="pl-break" label="Break between blocks (minutes)">
          <Input type="number" min={0} max={60} value={v.break_minutes} onChange={(e) => set({ break_minutes: Number(e.target.value) })} className="tabular" />
        </Field>
        <Field id="pl-prep" label="Exam prep (hours, for a 25% exam)">
          <Input type="number" min={1} max={60} value={v.exam_prep_hours} onChange={(e) => set({ exam_prep_hours: Number(e.target.value) })} className="tabular" />
        </Field>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[13px] font-medium">Rest days (no study planned)</legend>
        <div className="flex flex-wrap gap-3">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <label key={d} className="flex items-center gap-1.5 text-[13px]">
              <Checkbox checked={v.rest_days.includes(d)} onCheckedChange={(c) => set({ rest_days: c === true ? [...v.rest_days, d] : v.rest_days.filter((x) => x !== d) })} />
              {weekdayName(d, "short")}
            </label>
          ))}
        </div>
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save</Button>
      </DialogFooter>
    </form>
  );
}

function SessionDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a study block</DialogTitle>
          <DialogDescription>Planned study time; it also shows in your calendar.</DialogDescription>
        </DialogHeader>
        {open ? <SessionForm onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function SessionForm({ onClose }: { onClose: () => void }) {
  const ws = useWorkspace();
  const tasks = useEntities("tasks");
  const m = useEntityMutations("study_sessions", { created: "Study block added" });
  const [title, setTitle] = React.useState("");
  const [course, setCourse] = React.useState("none");
  const [task, setTask] = React.useState("none");
  const [date, setDate] = React.useState(ws.clock.date);
  const [start, setStart] = React.useState("16:00");
  const [end, setEnd] = React.useState("17:00");
  const openTasks = (tasks.data ?? []).filter((t) => !isDone(t) && (course === "none" || t.course_id === course));
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const t = openTasks.find((x) => x.id === task);
        await m.create.mutateAsync({ title: title || t?.title || "Study", course_id: course === "none" ? (t?.course_id ?? null) : course, task_id: t?.id ?? null, session_date: date, start_time: start, end_time: end });
        onClose();
      }}
    >
      <Field id="ss-title" label="What will you work on?">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Chapter 4 problems" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ss-course" label="Course" optional>
          <Select value={course} onValueChange={(v) => (setCourse(v), setTask("none"))}>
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
        <Field id="ss-task" label="Task" optional>
          <Select value={task} onValueChange={setTask}>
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
        <Field id="ss-date" label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field id="ss-start" label="From">
            <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} required />
          </Field>
          <Field id="ss-end" label="To">
            <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} required />
          </Field>
        </div>
      </div>
      {end <= start ? <p className="text-[12.5px] text-warning">The block must end after it starts.</p> : null}
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={end <= start}>
          Add block
        </Button>
      </DialogFooter>
    </form>
  );
}

export type { StudySession };
