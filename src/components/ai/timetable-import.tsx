"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, FileUp, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRepository } from "@/lib/data/provider";
import { errorMessage, qk } from "@/lib/data/hooks";
import { extractWithAi, fileToBase64 } from "@/lib/ai/client";
import { matchCourse, proposedConflicts, type TimetableExtraction } from "@/lib/domain/ai-import";
import { weekdayName } from "@/lib/domain/time";
import type { CourseSchedule } from "@/lib/domain/types";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { AiUnavailable, useAiReady } from "./tutor-chat";

const FILE_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];

type Row = { include: boolean; course_id: string | null; hint: string; kind: CourseSchedule["kind"]; weekday: number; start_time: string; end_time: string; location: string | null };

/** Reads a timetable (screenshot, PDF or pasted text) and proposes weekly sessions for this semester's courses. */
export function TimetableImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="size-4 text-primary" /> Import a timetable with AI
          </DialogTitle>
          <DialogDescription>Upload a screenshot or PDF of your timetable. The AI proposes weekly sessions; you match them to courses and choose what to add.</DialogDescription>
        </DialogHeader>
        {open ? <TimetableFlow onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function TimetableFlow({ onDone }: { onDone: () => void }) {
  const ready = useAiReady();
  const ws = useWorkspace();
  const repo = useRepository();
  const qc = useQueryClient();
  const [file, setFile] = React.useState<File | null>(null);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [rows, setRows] = React.useState<Row[] | null>(null);
  const [notes, setNotes] = React.useState<string[]>([]);
  const courses = ws.semesterCourses;

  if (!ready) return <AiUnavailable compact />;
  if (!courses.length) return <p className="text-[13px] text-muted-foreground">Add this semester&apos;s courses first — imported sessions are attached to them.</p>;

  const extract = async () => {
    setBusy(true);
    try {
      if (file && file.size > 10 * 1024 * 1024) throw new Error("Files must be 10 MB or smaller.");
      const res = await extractWithAi<TimetableExtraction>({
        kind: "timetable",
        ...(file ? { file: { media_type: file.type, data: await fileToBase64(file) } } : { text }),
        course_hints: courses.map((c) => (c.code ? `${c.code} ${c.name}` : c.name)),
      });
      setRows(res.data.sessions.map((s) => ({ include: true, course_id: matchCourse(s.course_hint, courses), hint: s.course_hint, kind: s.kind, weekday: s.weekday, start_time: s.start_time, end_time: s.end_time, location: s.location })));
      setNotes(res.data.notes);
      await repo.create("ai_usage", { feature: "timetable_import", model: res.model || "unknown", input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens }).catch(() => undefined);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!rows)
    return (
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void extract();
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="ti-file">Timetable file (screenshot or PDF, up to 10 MB)</Label>
          <div className="flex items-center gap-2">
            <Input id="ti-file" type="file" accept={FILE_TYPES.join(",")} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            {file ? (
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove file" onClick={() => setFile(null)}>
                <X />
              </Button>
            ) : null}
          </div>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="ti-text">…or paste it as text</Label>
          <Textarea id="ti-text" value={text} onChange={(e) => setText(e.target.value)} rows={5} disabled={Boolean(file)} maxLength={100000} />
        </div>
        <p className="text-[12px] text-muted-foreground">For .ics calendar files use Calendar → Import, which works without AI.</p>
        <DialogFooter>
          <Button type="submit" disabled={busy || (!file && !text.trim())}>
            {busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <FileUp />} {busy ? "Reading…" : "Read timetable"}
          </Button>
        </DialogFooter>
      </form>
    );

  const chosen = rows.filter((r) => r.include && r.course_id && r.end_time > r.start_time);
  const conflicts = proposedConflicts(
    chosen.map((r) => ({ course_id: r.course_id!, kind: r.kind, weekday: r.weekday, start_time: r.start_time, end_time: r.end_time, location: r.location })),
    ws.semesterSchedules,
  );
  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = async () => {
    setBusy(true);
    let added = 0;
    try {
      for (const r of chosen) {
        await repo.createSchedule({ course_id: r.course_id!, kind: r.kind, weekday: r.weekday, start_time: r.start_time, end_time: r.end_time, location: r.location });
        added++;
      }
      toast.success(`${added} session${added === 1 ? "" : "s"} added to your timetable`);
      onDone();
    } catch (e) {
      toast.error(`${errorMessage(e)} (${added} added before the error)`);
    } finally {
      await qc.invalidateQueries({ queryKey: qk.schedules });
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4">
      {rows.length === 0 ? <p className="text-[13px] text-muted-foreground">No weekly sessions were found in that file.</p> : null}
      <ul className="grid gap-2" aria-label="Proposed sessions">
        {rows.map((r, i) => (
          <li key={i} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1 rounded-lg border border-border p-2.5 text-[13px]">
            <Checkbox checked={r.include} onCheckedChange={(v) => set(i, { include: v === true })} aria-label={`Include ${r.hint} on ${weekdayName(r.weekday)}`} />
            <div className="flex flex-wrap items-center gap-2">
              <Select value={r.course_id ?? "none"} onValueChange={(v) => set(i, { course_id: v === "none" ? null : v })}>
                <SelectTrigger className="h-8 w-56" aria-label={`Course for “${r.hint}”`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Choose a course…</SelectItem>
                  {courses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code ? `${c.code} · ` : ""}
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="capitalize">{r.kind.replace("_", " ")}</span>
              <span>{weekdayName(r.weekday)}</span>
              <span className="font-mono tabular">
                {r.start_time}–{r.end_time}
              </span>
              {r.location ? <span className="text-muted-foreground">{r.location}</span> : null}
              <span className="text-[11.5px] text-subtle-foreground">read as “{r.hint}”</span>
            </div>
          </li>
        ))}
      </ul>
      {conflicts.length || notes.length || rows.some((r) => r.include && !r.course_id) ? (
        <ul className="grid gap-1 rounded-lg border border-warning/40 bg-warning/10 p-3 text-[12.5px]" aria-label="Things to check">
          {rows.some((r) => r.include && !r.course_id) ? <li>Rows without a course are skipped.</li> : null}
          {conflicts.map((c, k) => (
            <li key={k}>
              <AlertTriangle className="mr-1 inline size-3.5" aria-hidden /> Overlap on {weekdayName(c.a.weekday)} ({c.overlapMinutes} min).
            </li>
          ))}
          {notes.map((n, k) => (
            <li key={`n${k}`}>AI note: {n}</li>
          ))}
        </ul>
      ) : null}
      <DialogFooter>
        <Button variant="secondary" onClick={() => setRows(null)}>
          Start over
        </Button>
        <Button onClick={() => void save()} disabled={busy || !chosen.length}>
          Add {chosen.length} session{chosen.length === 1 ? "" : "s"}
        </Button>
      </DialogFooter>
    </div>
  );
}
