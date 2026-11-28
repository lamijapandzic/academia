"use client";

import * as React from "react";
import { AlertTriangle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useEntityMutations } from "@/lib/data/hooks";
import { conflictsFor, type CalendarItem } from "@/lib/domain/calendar";
import { validateEntity, type EntityInput } from "@/lib/domain/schemas";
import { EVENT_KINDS, type CalendarEvent, type Course } from "@/lib/domain/types";
import { isoWeekday, minutesToTime, timeToMinutes, WEEKDAYS } from "@/lib/domain/time";
import { errorMessage } from "@/lib/data/hooks";
import { EVENT_KIND_LABEL } from "./calendar-shared";

export interface EventDraft {
  start_date: string;
  start_time?: string | null;
  end_time?: string | null;
  all_day?: boolean;
  course_id?: string | null;
  kind?: CalendarEvent["kind"];
}

type RepeatMode = "none" | "daily" | "weekly" | "monthly";

type FormState = Pick<CalendarEvent, "title" | "kind" | "course_id" | "start_date" | "end_date" | "start_time" | "end_time" | "all_day" | "recurrence" | "exdates" | "external_uid"> & {
  location: string;
  notes: string;
};

export function EventDialog({
  open,
  onOpenChange,
  event,
  draft,
  occurrenceDate,
  courses,
  agenda,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  event: CalendarEvent | null;
  draft: EventDraft | null;
  /** Date of the clicked occurrence (for "skip this date" on recurring events). */
  occurrenceDate?: string | null;
  courses: Course[];
  agenda: CalendarItem[];
}) {
  const m = useEntityMutations("calendar_events");
  const init = React.useMemo<FormState>(() => {
    if (event)
      return {
        title: event.title,
        kind: event.kind,
        course_id: event.course_id,
        start_date: event.start_date,
        end_date: event.end_date,
        start_time: event.start_time,
        end_time: event.end_time,
        all_day: event.all_day,
        recurrence: event.recurrence,
        exdates: event.exdates,
        external_uid: event.external_uid,
        notes: event.notes ?? "",
        location: event.location ?? "",
      };
    const d = draft ?? { start_date: new Date().toISOString().slice(0, 10) };
    const start = d.start_time ?? "09:00";
    return {
      title: "",
      kind: d.kind ?? "personal",
      course_id: d.course_id ?? null,
      start_date: d.start_date,
      end_date: d.start_date,
      start_time: d.all_day ? null : start,
      end_time: d.all_day ? null : (d.end_time ?? minutesToTime(Math.min(timeToMinutes(start) + 60, 23 * 60 + 45))),
      all_day: d.all_day ?? false,
      recurrence: null,
      exdates: [],
      location: "",
      notes: "",
      external_uid: null,
    };
  }, [event, draft]);

  const [v, setV] = React.useState<FormState>(init);
  const [error, setError] = React.useState<string | null>(null);
  const [prevInit, setPrevInit] = React.useState(init);
  if (prevInit !== init) {
    setPrevInit(init);
    setV(init);
    setError(null);
  }

  const repeat: RepeatMode = v.recurrence?.freq ?? "none";
  const set = (patch: Partial<FormState>) => setV((x) => ({ ...x, ...patch }));
  const setRepeat = (mode: RepeatMode) =>
    set({ recurrence: mode === "none" ? null : { freq: mode, interval: v.recurrence?.interval ?? 1, weekdays: mode === "weekly" ? (v.recurrence?.weekdays?.length ? v.recurrence.weekdays : [isoWeekday(v.start_date)]) : undefined, until: v.recurrence?.until ?? null } });

  const clashes =
    !v.all_day && v.start_time && v.end_time && v.end_time > v.start_time
      ? conflictsFor(agenda, v.start_date, timeToMinutes(v.start_time), timeToMinutes(v.end_time), event ? `event:${event.id}:${v.start_date}` : undefined)
      : [];

  const save = async () => {
    try {
      const input = {
        title: v.title,
        kind: v.kind,
        course_id: v.course_id,
        start_date: v.start_date,
        end_date: v.all_day ? (v.end_date < v.start_date ? v.start_date : v.end_date) : v.start_date,
        start_time: v.all_day ? null : v.start_time,
        end_time: v.all_day ? null : v.end_time,
        all_day: v.all_day,
        recurrence: v.recurrence,
        exdates: v.exdates,
        location: v.location,
        notes: v.notes,
        external_uid: v.external_uid,
      } as EntityInput<"calendar_events">;
      validateEntity("calendar_events", input);
      if (event) await m.update.mutateAsync({ id: event.id, patch: input });
      else await m.create.mutateAsync(input);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{event ? "Edit event" : "New event"}</DialogTitle>
          <DialogDescription>Times are in your time zone. Lectures come from course schedules and exams from assessments.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {error ? (
            <p role="alert" className="rounded-md border border-danger/25 bg-danger/8 px-3 py-2 text-[13px] text-danger">
              {error}
            </p>
          ) : null}
          <Field id="ev-title" label="Title">
            <Input autoFocus value={v.title} onChange={(e) => set({ title: e.target.value })} placeholder="Study group" maxLength={200} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field id="ev-kind" label="Type">
              <Select value={v.kind} onValueChange={(k) => set({ kind: k as CalendarEvent["kind"] })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVENT_KINDS.map((k) => (
                    <SelectItem key={k} value={k}>
                      {EVENT_KIND_LABEL[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="ev-course" label="Course">
              <Select value={v.course_id ?? "none"} onValueChange={(c) => set({ course_id: c === "none" ? null : c })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <label className="flex items-center gap-2 text-[13px]">
            <Switch checked={v.all_day} onCheckedChange={(on) => set({ all_day: on, start_time: on ? null : "09:00", end_time: on ? null : "10:00" })} /> All day
          </label>
          <div className="grid grid-cols-3 gap-3">
            <Field id="ev-date" label={v.all_day ? "Starts" : "Date"}>
              <Input type="date" value={v.start_date} onChange={(e) => set({ start_date: e.target.value, end_date: v.end_date < e.target.value ? e.target.value : v.end_date })} />
            </Field>
            {v.all_day ? (
              <Field id="ev-end-date" label="Ends" className="col-span-2">
                <Input type="date" value={v.end_date} min={v.start_date} onChange={(e) => set({ end_date: e.target.value })} />
              </Field>
            ) : (
              <>
                <Field id="ev-start" label="From">
                  <Input type="time" step={300} className="tabular" value={v.start_time ?? ""} onChange={(e) => set({ start_time: e.target.value })} />
                </Field>
                <Field id="ev-end" label="To">
                  <Input type="time" step={300} className="tabular" value={v.end_time ?? ""} onChange={(e) => set({ end_time: e.target.value })} />
                </Field>
              </>
            )}
          </div>
          {clashes.length ? (
            <p role="status" className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/8 px-3 py-2 text-[12.5px]">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning" />
              Overlaps with {clashes.map((c) => `${c.title} (${minutesToTime(c.start_minutes!)}–${minutesToTime(c.end_minutes!)})`).join(", ")}. You can still save it.
            </p>
          ) : null}

          <div className="grid gap-3 rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <label htmlFor="ev-repeat">Repeats</label>
              <Select value={repeat} onValueChange={(r) => setRepeat(r as RepeatMode)}>
                <SelectTrigger id="ev-repeat" className="h-8 w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Never</SelectItem>
                  <SelectItem value="daily">Daily</SelectItem>
                  <SelectItem value="weekly">Weekly</SelectItem>
                  <SelectItem value="monthly">Monthly</SelectItem>
                </SelectContent>
              </Select>
              {v.recurrence ? (
                <>
                  <span className="text-muted-foreground">every</span>
                  <Input
                    type="number"
                    min={1}
                    max={52}
                    aria-label="Repeat interval"
                    value={v.recurrence.interval}
                    onChange={(e) => set({ recurrence: { ...v.recurrence!, interval: Math.max(1, Math.min(52, Number(e.target.value) || 1)) } })}
                    className="h-8 w-16 tabular"
                  />
                  <span className="text-muted-foreground">{repeat === "daily" ? "day(s)" : repeat === "weekly" ? "week(s)" : "month(s)"}</span>
                </>
              ) : null}
            </div>
            {v.recurrence?.freq === "weekly" ? (
              <div role="group" aria-label="Repeat on" className="flex flex-wrap gap-1">
                {WEEKDAYS.map((d) => {
                  const on = v.recurrence!.weekdays?.includes(d.value) ?? false;
                  return (
                    <button
                      key={d.value}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        const cur = v.recurrence!.weekdays ?? [];
                        const next = on ? cur.filter((x) => x !== d.value) : [...cur, d.value].sort();
                        set({ recurrence: { ...v.recurrence!, weekdays: next.length ? next : cur } });
                      }}
                      className={`h-8 w-11 rounded-md border text-[12px] ${on ? "border-primary/50 bg-primary-soft font-medium" : "border-border text-muted-foreground"}`}
                    >
                      {d.short}
                    </button>
                  );
                })}
              </div>
            ) : null}
            {v.recurrence ? (
              <div className="flex items-center gap-2 text-[13px]">
                <label htmlFor="ev-until">Until</label>
                <Input id="ev-until" type="date" min={v.start_date} value={v.recurrence.until ?? ""} onChange={(e) => set({ recurrence: { ...v.recurrence!, until: e.target.value || null } })} className="h-8 w-44" />
                <span className="text-[12px] text-muted-foreground">Leave empty to repeat indefinitely</span>
              </div>
            ) : null}
            {event?.exdates.length ? <p className="text-[12px] text-muted-foreground">{event.exdates.length} skipped date{event.exdates.length === 1 ? "" : "s"} in this series.</p> : null}
          </div>

          <Field id="ev-location" label="Location" optional>
            <Input value={v.location ?? ""} onChange={(e) => set({ location: e.target.value })} maxLength={200} />
          </Field>
          <Field id="ev-notes" label="Notes" optional>
            <Textarea rows={2} value={v.notes ?? ""} onChange={(e) => set({ notes: e.target.value })} maxLength={4000} />
          </Field>

          <DialogFooter className="sm:justify-between">
            {event ? (
              <div className="flex flex-wrap gap-1">
                {event.recurrence && occurrenceDate ? (
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      await m.update.mutateAsync({ id: event.id, patch: { exdates: [...new Set([...event.exdates, occurrenceDate])] } });
                      onOpenChange(false);
                    }}
                  >
                    Skip this date
                  </Button>
                ) : null}
                <Button
                  variant="danger-ghost"
                  onClick={async () => {
                    await m.remove.mutateAsync(event.id);
                    onOpenChange(false);
                  }}
                >
                  <Trash2 /> {event.recurrence ? "Delete series" : "Delete"}
                </Button>
              </div>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={m.create.isPending || m.update.isPending}>
                Save
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
