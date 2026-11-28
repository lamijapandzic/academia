"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, CalendarCheck, Settings2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { CourseDot } from "@/components/academic/course-dot";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { attendanceStats, expectedSessions, type AttendanceStats, type ExpectedSession } from "@/lib/domain/attendance";
import { ATTENDANCE_STATUSES, type AttendancePolicy, type AttendanceRecord, type AttendanceStatus, type Course, type SessionKind } from "@/lib/domain/types";
import { formatDate, formatPercent, SESSION_KIND_LABEL } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<AttendanceStatus, string> = { present: "Present", late: "Late", absent: "Absent", excused: "Excused", cancelled: "Cancelled" };
const STATUS_STYLE: Record<AttendanceStatus, string> = {
  present: "border-success/40 bg-success/12 text-success",
  late: "border-warning/40 bg-warning/12 text-warning",
  absent: "border-danger/40 bg-danger/12 text-danger",
  excused: "border-info/40 bg-info/12 text-info",
  cancelled: "border-border-strong bg-surface-2 text-muted-foreground",
};
const STATUS_SHORT: Record<AttendanceStatus, string> = { present: "P", late: "L", absent: "A", excused: "E", cancelled: "C" };

export interface CourseAttendanceData {
  course: Course;
  policy: AttendancePolicy | null;
  records: AttendanceRecord[];
  past: ExpectedSession[];
  stats: AttendanceStats;
}

/** Attendance data for every active course in the current semester. */
export function useAttendanceData(): { data: CourseAttendanceData[]; loading: boolean } {
  const ws = useWorkspace();
  const policies = useEntities("attendance_policies");
  const records = useEntities("attendance_records");
  const sem = ws.currentSemester;
  const data = React.useMemo(() => {
    if (!sem) return [];
    return ws.semesterCourses.map((course) => {
      const policy = (policies.data ?? []).find((p) => p.course_id === course.id) ?? null;
      const kinds = policy?.tracked_kinds?.length ? policy.tracked_kinds : undefined;
      const schedules = ws.semesterSchedules.filter((s) => s.course_id === course.id && s.kind !== "office_hours");
      const past = expectedSessions(schedules, sem, ws.clock.date, kinds);
      const all = expectedSessions(schedules, sem, sem.end_date, kinds);
      const own = (records.data ?? []).filter((r) => r.course_id === course.id);
      return { course, policy, records: own, past, stats: attendanceStats(own, past, all.length, policy) };
    });
  }, [sem, ws.semesterCourses, ws.semesterSchedules, ws.clock.date, policies.data, records.data]);
  return { data, loading: policies.isPending || records.isPending };
}

function StatusBadge({ stats }: { stats: AttendanceStats }) {
  if (stats.status === "no_policy") return <Badge variant="outline">No requirement set</Badge>;
  if (stats.status === "exceeded") return <Badge variant="danger">Limit exceeded</Badge>;
  if (stats.status === "warning") return <Badge variant="warning">Close to the limit</Badge>;
  return <Badge variant="success">Within limit</Badge>;
}

function StatusPicker({ value, onChange, label }: { value: AttendanceStatus | null; onChange: (s: AttendanceStatus | null) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1">
      {ATTENDANCE_STATUSES.map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={value === s}
          onClick={() => onChange(value === s ? null : s)}
          className={cn("h-7 rounded-md border px-2 text-[12px] transition-colors", value === s ? STATUS_STYLE[s] + " font-medium" : "border-border text-muted-foreground hover:border-border-strong hover:text-foreground")}
        >
          {STATUS_LABEL[s]}
        </button>
      ))}
    </div>
  );
}

function useMark() {
  const m = useEntityMutations("attendance_records");
  return (course: Course, session: ExpectedSession, existing: AttendanceRecord | undefined, status: AttendanceStatus | null) => {
    if (status == null) {
      if (existing) m.remove.mutate(existing.id);
    } else if (existing) m.update.mutate({ id: existing.id, patch: { status } });
    else m.create.mutate({ course_id: course.id, schedule_id: session.schedule.id, session_date: session.date, kind: session.schedule.kind, status });
  };
}

/* ------------------------------------------------------------------ */

export function AttendanceOverview() {
  const ws = useWorkspace();
  const { data, loading } = useAttendanceData();
  const mark = useMark();
  const [policyFor, setPolicyFor] = React.useState<CourseAttendanceData | null>(null);
  const todays = data.flatMap((d) => d.past.filter((s) => s.date === ws.clock.date).map((s) => ({ d, s, rec: d.records.find((r) => r.schedule_id === s.schedule.id && r.session_date === s.date) })));

  return (
    <>
      <PageHeader title="Attendance" description="Track lectures, tutorials, labs and seminars against each course's own policy. Different absences can have different consequences — set the rule from your syllabus." />
      {loading ? (
        <Skeleton className="h-64" />
      ) : !ws.currentSemester || data.length === 0 ? (
        <EmptyState icon={CalendarCheck} title="No courses to track" description="Add courses with weekly sessions to start tracking attendance." />
      ) : (
        <div className="grid gap-8">
          {todays.length ? (
            <section aria-labelledby="today-att" className="grid gap-2">
              <h2 id="today-att" className="text-[13px] font-medium">
                Today
              </h2>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                {todays.map(({ d, s, rec }) => (
                  <li key={`${s.schedule.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                    <span className="flex items-center gap-2.5 text-[13px]">
                      <CourseDot color={d.course.color} /> {d.course.name}
                      <span className="text-muted-foreground">
                        · {SESSION_KIND_LABEL[s.schedule.kind]} {s.schedule.start_time}
                      </span>
                    </span>
                    <StatusPicker label={`Attendance for ${d.course.name} today`} value={rec?.status ?? null} onChange={(st) => mark(d.course, s, rec, st)} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section aria-label="Courses" className="grid gap-3 md:grid-cols-2">
            {data.map((d) => (
              <article key={d.course.id} className="grid gap-3 rounded-lg border border-border bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/courses/${d.course.id}?tab=attendance`} className="flex min-w-0 items-center gap-2 text-[14px] font-medium hover:underline">
                    <CourseDot color={d.course.color} className="size-2.5" />
                    <span className="truncate">{d.course.name}</span>
                  </Link>
                  <StatusBadge stats={d.stats} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-[12px]">
                  <Metric label="Attendance" value={formatPercent(d.stats.rate, 0)} />
                  <Metric label="Absences" value={d.stats.allowed_absences != null ? `${d.stats.absences_counted} / ${d.stats.allowed_absences}` : String(d.stats.absences_counted)} />
                  <Metric label="Not recorded" value={String(d.stats.unrecorded)} />
                </div>
                {d.stats.rate != null ? <Progress value={d.stats.rate} aria-label={`${d.course.name} attendance rate`} indicatorClassName={d.stats.status === "exceeded" ? "bg-danger" : d.stats.status === "warning" ? "bg-warning" : undefined} /> : null}
                {d.stats.status === "warning" || d.stats.status === "exceeded" ? (
                  <p className="flex items-start gap-1.5 text-[12px] text-foreground">
                    <AlertTriangle className={cn("mt-0.5 size-3.5 shrink-0", d.stats.status === "exceeded" ? "text-danger" : "text-warning")} />
                    {d.stats.status === "exceeded"
                      ? `You are ${-d.stats.remaining_absences!} absence${d.stats.remaining_absences === -1 ? "" : "s"} over the limit. Check your syllabus for what this means — some courses allow make-up work or excused absences.`
                      : `${d.stats.remaining_absences} absence${d.stats.remaining_absences === 1 ? "" : "s"} left before you reach the limit.`}
                  </p>
                ) : null}
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] text-muted-foreground">{policyText(d.policy)}</span>
                  <Button variant="ghost" size="sm" onClick={() => setPolicyFor(d)}>
                    <Settings2 /> Policy
                  </Button>
                </div>
              </article>
            ))}
          </section>
        </div>
      )}
      {policyFor ? <PolicyDialog course={policyFor.course} policy={policyFor.policy} onOpenChange={(o) => !o && setPolicyFor(null)} /> : null}
    </>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-muted-foreground">{label}</p>
      <p className="font-mono text-[16px] font-medium tabular">{value}</p>
    </div>
  );
}

function policyText(p: AttendancePolicy | null): string {
  if (!p || (p.min_percent == null && p.max_absences == null)) return "No attendance rule";
  const parts = [];
  if (p.min_percent != null) parts.push(`at least ${p.min_percent}%`);
  if (p.max_absences != null) parts.push(`max ${p.max_absences} absences`);
  const kinds = p.tracked_kinds.length ? ` · ${p.tracked_kinds.map((k) => SESSION_KIND_LABEL[k].toLowerCase()).join(", ")}` : "";
  return parts.join(", ") + kinds + (p.late_counts_as_absence ? " · late counts as absent" : "");
}

/* ------------------------------------------------------------------ */

export function CourseAttendance({ course }: { course: Course }) {
  const { data, loading } = useAttendanceData();
  const mark = useMark();
  const [policyOpen, setPolicyOpen] = React.useState(false);
  const d = data.find((x) => x.course.id === course.id);
  if (loading) return <Skeleton className="h-48" />;
  if (!d) return <EmptyState icon={CalendarCheck} title="Attendance is tracked for courses in the current semester" />;
  const sessions = [...d.past].reverse();

  return (
    <div className="grid max-w-3xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="grid gap-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[22px] font-medium tabular">{formatPercent(d.stats.rate, 0)}</span>
            <StatusBadge stats={d.stats} />
          </div>
          <p className="text-[12.5px] text-muted-foreground">
            {d.stats.present} present · {d.stats.late} late · {d.stats.absent} absent · {d.stats.excused} excused · {d.stats.cancelled} cancelled
            {d.stats.allowed_absences != null ? ` · ${Math.max(0, d.stats.remaining_absences ?? 0)} absences left` : ""}
          </p>
          <p className="text-[11.5px] text-subtle-foreground">{policyText(d.policy)}. Excused and cancelled sessions don&apos;t count toward the rate.</p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => setPolicyOpen(true)}>
          <Settings2 /> Attendance policy
        </Button>
      </div>

      {sessions.length ? (
        <section aria-label="Attendance calendar" className="grid gap-2">
          <h2 className="text-[13px] font-medium">Sessions so far</h2>
          <ul className="flex flex-wrap gap-1" aria-label="Attendance by session, oldest first">
            {d.past.map((s) => {
              const rec = d.records.find((r) => r.schedule_id === s.schedule.id && r.session_date === s.date);
              return (
                <li
                  key={`${s.schedule.id}:${s.date}`}
                  title={`${formatDate(s.date, { day: "numeric", month: "short" })} · ${SESSION_KIND_LABEL[s.schedule.kind]} · ${rec ? STATUS_LABEL[rec.status] : "Not recorded"}`}
                  className={cn("flex size-6 items-center justify-center rounded-[4px] border font-mono text-[10px]", rec ? STATUS_STYLE[rec.status] : "border-dashed border-border-strong text-subtle-foreground")}
                >
                  {rec ? STATUS_SHORT[rec.status] : "·"}
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] text-subtle-foreground">P present · L late · A absent · E excused · C cancelled · dotted = not recorded</p>
        </section>
      ) : null}

      {sessions.length === 0 ? (
        <EmptyState compact icon={CalendarCheck} title="No sessions yet" description="Past sessions from this course's weekly schedule appear here to mark." />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {sessions.map((s) => {
            const rec = d.records.find((r) => r.schedule_id === s.schedule.id && r.session_date === s.date);
            return (
              <li key={`${s.schedule.id}:${s.date}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                <span className="text-[13px]">
                  {formatDate(s.date, { weekday: "short", day: "numeric", month: "short" })}
                  <span className="text-muted-foreground">
                    {" "}
                    · {SESSION_KIND_LABEL[s.schedule.kind]} {s.schedule.start_time}
                  </span>
                </span>
                <StatusPicker label={`Attendance on ${formatDate(s.date, { day: "numeric", month: "long" })}`} value={rec?.status ?? null} onChange={(st) => mark(course, s, rec, st)} />
              </li>
            );
          })}
        </ul>
      )}
      {policyOpen ? <PolicyDialog course={course} policy={d.policy} onOpenChange={setPolicyOpen} /> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function PolicyDialog({ course, policy, onOpenChange }: { course: Course; policy: AttendancePolicy | null; onOpenChange: (o: boolean) => void }) {
  const m = useEntityMutations("attendance_policies", { updated: "Policy saved", created: "Policy saved" });
  const [minPercent, setMinPercent] = React.useState(policy?.min_percent?.toString() ?? "");
  const [maxAbs, setMaxAbs] = React.useState(policy?.max_absences?.toString() ?? "");
  const [kinds, setKinds] = React.useState<SessionKind[]>(policy?.tracked_kinds ?? []);
  const [late, setLate] = React.useState(policy?.late_counts_as_absence ?? false);
  const [notes, setNotes] = React.useState(policy?.notes ?? "");
  const save = async () => {
    const values = {
      course_id: course.id,
      min_percent: minPercent === "" ? null : Number(minPercent),
      max_absences: maxAbs === "" ? null : Math.round(Number(maxAbs)),
      tracked_kinds: kinds,
      late_counts_as_absence: late,
      notes,
    };
    if (policy) await m.update.mutateAsync({ id: policy.id, patch: values });
    else await m.create.mutateAsync(values);
    onOpenChange(false);
  };
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Attendance policy</DialogTitle>
          <DialogDescription>{course.name} — copy the rule from your syllabus. Leave both limits empty if attendance isn&apos;t required.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            <Field id="pol-min" label="Minimum attendance (%)">
              <Input type="number" min={0} max={100} className="tabular" value={minPercent} onChange={(e) => setMinPercent(e.target.value)} />
            </Field>
            <Field id="pol-max" label="Max absences">
              <Input type="number" min={0} max={500} className="tabular" value={maxAbs} onChange={(e) => setMaxAbs(e.target.value)} />
            </Field>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-[13px] font-medium">Applies to</legend>
            <div className="flex flex-wrap gap-3">
              {(["lecture", "tutorial", "lab", "seminar"] as SessionKind[]).map((k) => (
                <label key={k} className="flex items-center gap-2 text-[13px]">
                  <Checkbox checked={kinds.includes(k)} onCheckedChange={(v) => setKinds((cur) => (v === true ? [...cur, k] : cur.filter((x) => x !== k)))} /> {SESSION_KIND_LABEL[k]}
                </label>
              ))}
            </div>
            <p className="text-[11.5px] text-muted-foreground">Leave all unchecked to track every session type.</p>
          </fieldset>
          <label className="flex items-center justify-between gap-3 text-[13px]">
            Count late arrivals as absences
            <Switch checked={late} onCheckedChange={setLate} />
          </label>
          <Field id="pol-notes" label="Notes" optional>
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Medical absences are excused with a certificate." />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={m.create.isPending || m.update.isPending}>
            Save policy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
