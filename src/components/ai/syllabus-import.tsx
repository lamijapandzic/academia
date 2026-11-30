"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FileUp, Loader2, Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRepository } from "@/lib/data/provider";
import { errorMessage, qk } from "@/lib/data/hooks";
import { extractWithAi, fileToBase64 } from "@/lib/ai/client";
import { proposedConflicts, reviewSyllabus, type SyllabusExtraction } from "@/lib/domain/ai-import";
import { SCALE_PRESETS } from "@/lib/domain/grades";
import { richTextToPlain } from "@/lib/domain/notes";
import { itemName } from "@/lib/universities/catalog";
import { COURSE_COLORS, type RichNode } from "@/lib/domain/types";
import { weekdayName } from "@/lib/domain/time";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { AiUnavailable, useAiReady } from "./tutor-chat";

const FILE_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const MAX_FILE = 10 * 1024 * 1024;
const ROLE_MAP = { lecturer: "lecturer", assistant: "teaching_assistant", coordinator: "professor", other: "other" } as const;

/** AI syllabus import: upload or paste → structured proposal → editable review → create. Nothing is saved before "Create course". */
export function SyllabusImportDialog({ open, onOpenChange, semesterId }: { open: boolean; onOpenChange: (o: boolean) => void; semesterId: string | null }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" /> Import a syllabus with AI
          </DialogTitle>
          <DialogDescription>The AI reads your syllabus and proposes the course, assessments, timetable and topics. You review and edit everything before it is saved.</DialogDescription>
        </DialogHeader>
        {open ? <SyllabusImportFlow semesterId={semesterId} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function SyllabusImportFlow({ semesterId, onDone }: { semesterId: string | null; onDone: () => void }) {
  const ready = useAiReady();
  const ws = useWorkspace();
  const repo = useRepository();
  const qc = useQueryClient();
  const router = useRouter();
  const [semester, setSemester] = React.useState(semesterId ?? ws.currentSemester?.id ?? ws.semesters[0]?.id ?? "");
  const [file, setFile] = React.useState<File | null>(null);
  const [text, setText] = React.useState("");
  const [busy, setBusy] = React.useState<"extract" | "create" | null>(null);
  const [x, setX] = React.useState<SyllabusExtraction | null>(null);
  const [includeSessions, setIncludeSessions] = React.useState<boolean[]>([]);
  const [confirmed, setConfirmed] = React.useState(false);

  if (!ready) return <AiUnavailable compact />;
  if (!ws.semesters.length) return <p className="text-[13px] text-muted-foreground">Create a semester first — imported courses are added to a semester.</p>;

  const sem = ws.semesters.find((s) => s.id === semester);
  const issues = x ? reviewSyllabus(x, ws.courses, semester) : [];
  const conflicts = x
    ? proposedConflicts(
        x.sessions.filter((_, i) => includeSessions[i]).map((s) => ({ course_id: "new", kind: s.kind, weekday: s.weekday, start_time: s.start_time, end_time: s.end_time, location: s.location })),
        ws.allSchedules.filter((s) => ws.courses.find((c) => c.id === s.course_id)?.semester_id === semester),
      )
    : [];
  const hasErrors = issues.some((i) => i.level === "error");
  const needsConfirm = issues.some((i) => i.level === "warning") || conflicts.length > 0;

  const extract = async () => {
    setBusy("extract");
    try {
      if (file && file.size > MAX_FILE) throw new Error("Files must be 10 MB or smaller.");
      const res = await extractWithAi<SyllabusExtraction>({
        kind: "syllabus",
        ...(file ? { file: { media_type: file.type, data: await fileToBase64(file) } } : { text }),
        term: sem ? { start_date: sem.start_date, end_date: sem.end_date } : null,
      });
      setX(res.data);
      setIncludeSessions(res.data.sessions.map(() => true));
      await repo.create("ai_usage", { feature: "syllabus_import", model: res.model || "unknown", input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens }).catch(() => undefined);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const create = async () => {
    if (!x) return;
    setBusy("create");
    let courseId: string | null = null;
    try {
      const course = await repo.createCourse({
        semester_id: semester,
        name: x.course.name.trim(),
        code: x.course.code,
        credits: x.course.credits,
        credit_unit: x.course.credit_unit ?? "ECTS",
        description: x.course.description,
        learning_objectives: x.course.learning_objectives,
        prerequisites: x.course.prerequisites,
        textbooks: x.course.textbooks,
        color: COURSE_COLORS[ws.courses.length % COURSE_COLORS.length],
      });
      courseId = course.id;
      const preset = SCALE_PRESETS.find((p) => p.id === (ws.profile?.university_id === "ius" ? "ius" : "percentage")) ?? SCALE_PRESETS[0]!;
      if (x.assessments.length) {
        await repo.create("grading_schemes", {
          course_id: course.id,
          mode: "weighted",
          pass_percent: x.pass_percent ?? preset.pass_percent,
          scale: preset.scale,
          university_id: ws.profile?.university_id === "ius" ? "ius" : null,
        });
        const cats = await repo.createMany(
          "assessment_categories",
          x.assessments.map((a, i) => ({ course_id: course.id, name: a.name.slice(0, 80), weight: a.weight_percent ?? 0, position: i })),
        );
        await repo.createMany(
          "assessments",
          x.assessments.flatMap((a, i) =>
            Array.from({ length: a.count }, (_, j) => ({
              course_id: course.id,
              category_id: cats[i]!.id,
              name: a.count > 1 ? `${itemName(a.name).slice(0, 110)} ${j + 1}` : a.name.slice(0, 120),
              kind: a.kind,
              max_points: 100,
              due_date: a.count === 1 ? a.due_date : null,
              min_required_percent: a.min_required_percent,
              position: i * 100 + j,
            })),
          ),
        );
      }
      for (const [i, s] of x.sessions.entries()) {
        if (!includeSessions[i] || s.end_time <= s.start_time) continue;
        await repo.createSchedule({ course_id: course.id, kind: s.kind, weekday: s.weekday, start_time: s.start_time, end_time: s.end_time, location: s.location });
      }
      for (const p of x.instructors.filter((p) => p.name.trim())) {
        await repo.createInstructor({ course_id: course.id, name: p.name, role: ROLE_MAP[p.role], office: p.office, office_hours: p.office_hours });
      }
      if (x.topics.length) {
        const content: RichNode = {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Topics from the syllabus (imported with AI — check against the original)." }] },
            { type: "orderedList", content: x.topics.map((t) => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: t.week ? `Week ${t.week}: ${t.title}` : t.title }] }] })) },
          ],
        };
        await repo.create("notes", { course_id: course.id, title: `${x.course.code ? `${x.course.code} ` : ""}syllabus topics`, content, content_text: richTextToPlain(content), template: "lecture", tags: ["syllabus"] });
      }
      await Promise.all([qc.invalidateQueries({ queryKey: qk.courses }), qc.invalidateQueries({ queryKey: qk.schedules }), qc.invalidateQueries({ queryKey: qk.instructors }), qc.invalidateQueries({ queryKey: ["entity"] })]);
      toast.success(`${course.name} created from the syllabus`);
      onDone();
      router.push(`/courses/${course.id}?tab=grades`);
    } catch (e) {
      if (courseId) await repo.deleteCourse(courseId).catch(() => undefined);
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  if (!x)
    return (
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void extract();
        }}
      >
        <Field id="si-semester" label="Add to semester">
          <Select value={semester} onValueChange={setSemester}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ws.semesters.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="grid gap-2">
          <Label htmlFor="si-file">Syllabus file (PDF or image, up to 10 MB)</Label>
          <div className="flex items-center gap-2">
            <Input
              id="si-file"
              type="file"
              accept={FILE_TYPES.join(",")}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                if (f && !FILE_TYPES.includes(f.type)) {
                  toast.error("Use a PDF, PNG, JPEG or WebP file.");
                  e.target.value = "";
                  return;
                }
                setFile(f);
                if (f) setText("");
              }}
            />
            {file ? (
              <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove file" onClick={() => setFile(null)}>
                <X />
              </Button>
            ) : null}
          </div>
        </div>
        <Field id="si-text" label="…or paste the syllabus text" optional>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} disabled={Boolean(file)} maxLength={100000} placeholder="Course outline, assessment table, schedule…" />
        </Field>
        <p className="text-[12px] text-muted-foreground">The file or text is sent to the AI service to be read, and isn&apos;t stored there by Academia. Add the file to your Library separately if you want to keep it.</p>
        <DialogFooter>
          <Button type="submit" disabled={busy != null || (!file && !text.trim())}>
            {busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <FileUp />} {busy ? "Reading the syllabus…" : "Read syllabus"}
          </Button>
        </DialogFooter>
      </form>
    );

  const setCourse = (patch: Partial<SyllabusExtraction["course"]>) => setX({ ...x, course: { ...x.course, ...patch } });
  const setAssessment = (i: number, patch: Partial<SyllabusExtraction["assessments"][number]>) => setX({ ...x, assessments: x.assessments.map((a, j) => (j === i ? { ...a, ...patch } : a)) });
  const total = x.assessments.reduce((s, a) => s + (a.weight_percent ?? 0), 0);

  return (
    <div className="grid gap-5">
      <section className="grid gap-3 sm:grid-cols-[1fr_140px_100px]" aria-label="Course">
        <Field id="si-name" label="Course name">
          <Input value={x.course.name} onChange={(e) => setCourse({ name: e.target.value })} maxLength={160} />
        </Field>
        <Field id="si-code" label="Code" optional>
          <Input value={x.course.code ?? ""} onChange={(e) => setCourse({ code: e.target.value || null })} maxLength={40} className="font-mono" />
        </Field>
        <Field id="si-credits" label={x.course.credit_unit ?? "ECTS"} optional>
          <Input type="number" min={0} max={60} step={0.5} value={x.course.credits ?? ""} onChange={(e) => setCourse({ credits: e.target.value === "" ? null : Number(e.target.value) })} className="tabular" />
        </Field>
      </section>

      <section className="grid gap-2" aria-labelledby="si-assess">
        <div className="flex items-center justify-between">
          <h3 id="si-assess" className="text-[13px] font-medium">
            Assessments
          </h3>
          <span className={total && Math.abs(total - 100) > 0.01 ? "text-[12px] text-warning" : "text-[12px] text-muted-foreground"}>Total {Math.round(total * 100) / 100}%</span>
        </div>
        {x.assessments.map((a, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_80px_70px_auto] items-center gap-2">
            <Input aria-label={`Assessment ${i + 1} name`} value={a.name} onChange={(e) => setAssessment(i, { name: e.target.value })} className="h-8 text-[13px]" />
            <Input aria-label={`Assessment ${i + 1} weight`} type="number" min={0} max={100} step={0.5} value={a.weight_percent ?? ""} placeholder="%" onChange={(e) => setAssessment(i, { weight_percent: e.target.value === "" ? null : Number(e.target.value) })} className="h-8 text-[13px] tabular" />
            <Input aria-label={`Assessment ${i + 1} number of items`} type="number" min={1} max={30} value={a.count} onChange={(e) => setAssessment(i, { count: Math.max(1, Math.min(30, Math.round(Number(e.target.value) || 1))) })} className="h-8 text-[13px] tabular" />
            <Button variant="ghost" size="icon-xs" aria-label={`Remove ${a.name}`} onClick={() => setX({ ...x, assessments: x.assessments.filter((_, j) => j !== i) })}>
              <X />
            </Button>
          </div>
        ))}
        <Button variant="ghost" size="sm" className="w-fit" onClick={() => setX({ ...x, assessments: [...x.assessments, { name: "", kind: "other", weight_percent: null, count: 1, due_date: null, min_required_percent: null }] })}>
          <Plus /> Add assessment
        </Button>
      </section>

      {x.sessions.length ? (
        <section className="grid gap-2" aria-labelledby="si-sessions">
          <h3 id="si-sessions" className="text-[13px] font-medium">
            Weekly sessions
          </h3>
          {x.sessions.map((s, i) => (
            <label key={i} className="flex items-center gap-2 text-[13px]">
              <Checkbox checked={includeSessions[i] ?? false} onCheckedChange={(v) => setIncludeSessions((arr) => arr.map((b, j) => (j === i ? v === true : b)))} />
              <span className="capitalize">{s.kind.replace("_", " ")}</span> · {weekdayName(s.weekday)} <span className="font-mono tabular">{s.start_time}–{s.end_time}</span>
              {s.location ? <span className="text-muted-foreground">· {s.location}</span> : null}
            </label>
          ))}
        </section>
      ) : null}

      <p className="text-[12.5px] text-muted-foreground">
        Also found: {x.instructors.length} instructor{x.instructors.length === 1 ? "" : "s"}, {x.topics.length} topic{x.topics.length === 1 ? "" : "s"} (saved as a note), {x.course.learning_objectives.length} learning objective{x.course.learning_objectives.length === 1 ? "" : "s"}.
      </p>

      {issues.length || conflicts.length || x.notes.length ? (
        <ul className="grid gap-1.5 rounded-lg border border-warning/40 bg-warning/10 p-3 text-[12.5px]" aria-label="Things to check">
          {issues.map((i, k) => (
            <li key={`i${k}`} className={i.level === "error" ? "text-danger" : ""}>
              <AlertTriangle className="mr-1 inline size-3.5" aria-hidden /> {i.message}
            </li>
          ))}
          {conflicts.map((c, k) => (
            <li key={`c${k}`}>
              <AlertTriangle className="mr-1 inline size-3.5" aria-hidden /> A session on {weekdayName(c.a.weekday)} overlaps an existing class by {c.overlapMinutes} min.
            </li>
          ))}
          {x.notes.map((n, k) => (
            <li key={`n${k}`}>AI note: {n}</li>
          ))}
        </ul>
      ) : null}

      {needsConfirm ? (
        <div className="flex items-start gap-2.5">
          <Checkbox id="si-confirm" checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} className="mt-0.5" />
          <Label htmlFor="si-confirm" className="leading-snug font-normal">
            I&apos;ve checked the items above against the syllabus.
          </Label>
        </div>
      ) : null}

      <DialogFooter>
        <Button variant="secondary" onClick={() => setX(null)}>
          Start over
        </Button>
        <Button onClick={() => void create()} disabled={busy != null || hasErrors || !x.course.name.trim() || (needsConfirm && !confirmed)}>
          {busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : null} Create course
        </Button>
      </DialogFooter>
    </div>
  );
}
