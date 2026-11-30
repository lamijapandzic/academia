"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Bookmark, Bot, CircleHelp, Mic, NotebookPen, Pause, Play, Presentation, Square, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { CourseDot } from "@/components/academic/course-dot";
import { useAiReady } from "@/components/ai/tutor-chat";
import { useDocumentUrl } from "@/components/library/use-documents";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage, useEntities, useEntityMutations } from "@/lib/data/hooks";
import { adviceWithAi } from "@/lib/ai/client";
import type { Advice } from "@/lib/domain/briefing";
import { documentMimeType } from "@/lib/domain/documents";
import { richTextToPlain } from "@/lib/domain/notes";
import type { Lecture, LectureMarker, RichNode } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const MARKER_ICON = { bookmark: Bookmark, question: CircleHelp, important: Star } as const;
const MARKER_LABEL = { bookmark: "Bookmark", question: "Question", important: "Important" } as const;

/** Builds the lecture note: markers with timestamps, typed notes and the transcript. Pure. */
export function lectureNote(title: string, markers: LectureMarker[], notes: string, transcript: string): RichNode {
  const p = (text: string): RichNode => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
  const h = (text: string): RichNode => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
  return {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: title }] },
      ...(markers.length ? [h("Moments"), { type: "bulletList", content: markers.map((m) => ({ type: "listItem", content: [p(`[${clock(m.t)}] ${MARKER_LABEL[m.kind]}: ${m.label}`)] })) }] : []),
      h("Notes"),
      ...(notes.trim() ? notes.split(/\n{2,}/).map((x) => p(x.trim())) : [p("")]),
      ...(transcript.trim() ? [h("Transcript (automatic — may contain errors)"), ...transcript.split(/\n+/).map((x) => p(x.trim()))] : []),
    ],
  };
}

export function LecturesView({ courseId, embedded }: { courseId?: string; embedded?: boolean }) {
  const ws = useWorkspace();
  const lectures = useEntities("lectures");
  const list = (lectures.data ?? []).filter((l) => !courseId || l.course_id === courseId).sort((a, b) => b.lecture_date.localeCompare(a.lecture_date) || b.created_at.localeCompare(a.created_at));
  return (
    <div className="grid gap-6">
      {embedded ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-muted-foreground">Recorded lectures with timestamped notes.</p>
          <Button asChild size="sm">
            <Link href={`/lectures/record${courseId ? `?course=${courseId}` : ""}`}>
              <Mic /> Record a lecture
            </Link>
          </Button>
        </div>
      ) : (
        <PageHeader
          title="Lecture Companion"
          description="Record a lecture in your browser, drop timestamped bookmarks and questions, and type notes alongside. Everything is saved to your library and notes."
          actions={
            <Button asChild>
              <Link href="/lectures/record">
                <Mic /> Record a lecture
              </Link>
            </Button>
          }
        />
      )}
      {lectures.isPending ? (
        <Skeleton className="h-32" />
      ) : !list.length ? (
        <EmptyState icon={Presentation} title="No lectures yet" description="Ask your lecturer before recording, and follow your university's rules on recording classes." />
      ) : (
        <ul className="grid gap-2" aria-label="Lectures">
          {list.map((l) => {
            const c = ws.courses.find((x) => x.id === l.course_id);
            return (
              <li key={l.id}>
                <Link href={`/lectures/${l.id}`} className="flex items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 hover:bg-surface-hover">
                  {c ? <CourseDot color={c.color} /> : <Presentation className="size-4 text-muted-foreground" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{l.title}</span>
                    <span className="block text-[12px] text-muted-foreground">
                      {formatDate(l.lecture_date)}
                      {c ? ` · ${c.name}` : ""}
                      {l.duration_seconds ? ` · ${clock(l.duration_seconds)}` : ""}
                    </span>
                  </span>
                  {l.markers.length ? <Badge variant="neutral">{l.markers.length} moments</Badge> : null}
                  {l.audio_document_id ? <Badge variant="outline">Audio</Badge> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

type SpeechRec = { continuous: boolean; interimResults: boolean; lang: string; start: () => void; stop: () => void; onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null; onend: (() => void) | null };
function speechRecognition(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function LectureRecorder({ defaultCourseId }: { defaultCourseId: string | null }) {
  const ws = useWorkspace();
  const repo = useRepository();
  const qc = useQueryClient();
  const router = useRouter();
  const [title, setTitle] = React.useState(`Lecture ${formatDate(ws.clock.date)}`);
  const [course, setCourse] = React.useState(defaultCourseId ?? ws.semesterCourses[0]?.id ?? "none");
  const [state, setState] = React.useState<"idle" | "recording" | "paused" | "saving">("idle");
  const [elapsed, setElapsed] = React.useState(0);
  const [markers, setMarkers] = React.useState<LectureMarker[]>([]);
  const [label, setLabel] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [live, setLive] = React.useState(false);
  const [transcript, setTranscript] = React.useState("");
  const [interim, setInterim] = React.useState("");
  const recorder = React.useRef<MediaRecorder | null>(null);
  const chunks = React.useRef<Blob[]>([]);
  const recognition = React.useRef<SpeechRec | null>(null);
  const startedAt = React.useRef(0);
  const pausedTotal = React.useRef(0);
  const pausedAt = React.useRef<number | null>(null);
  const SR = speechRecognition();

  React.useEffect(() => {
    if (state !== "recording") return;
    const id = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt.current - pausedTotal.current) / 1000)), 500);
    return () => window.clearInterval(id);
  }, [state]);

  const startTranscript = () => {
    if (!SR || !live) return;
    const r = new SR();
    r.continuous = true;
    r.interimResults = true;
    r.lang = ws.profile?.preferred_language === "bs" ? "bs-BA" : ws.profile?.preferred_language === "tr" ? "tr-TR" : "en-US";
    r.onresult = (e) => {
      let fin = "";
      let tmp = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        if (res.isFinal) fin += res[0].transcript;
        else tmp += res[0].transcript;
      }
      if (fin) setTranscript((t) => `${t}${t ? "\n" : ""}[${clock((Date.now() - startedAt.current - pausedTotal.current) / 1000)}] ${fin.trim()}`);
      setInterim(tmp);
    };
    r.onend = () => {
      if (recognition.current === r && recorder.current?.state === "recording") r.start(); // keeps going after silence timeouts
    };
    recognition.current = r;
    r.start();
  };

  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg"].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.start(5000);
      recorder.current = rec;
      startedAt.current = Date.now();
      pausedTotal.current = 0;
      setState("recording");
      startTranscript();
    } catch {
      toast.error("Microphone access was refused or isn't available.");
    }
  };

  const pause = () => {
    recorder.current?.pause();
    recognition.current?.stop();
    pausedAt.current = Date.now();
    setState("paused");
  };
  const resume = () => {
    recorder.current?.resume();
    if (pausedAt.current) pausedTotal.current += Date.now() - pausedAt.current;
    pausedAt.current = null;
    setState("recording");
    startTranscript();
  };

  const mark = (kind: LectureMarker["kind"]) => {
    setMarkers((m) => [...m, { t: elapsed, kind, label: label.trim() || MARKER_LABEL[kind] }]);
    setLabel("");
  };

  const stopAndSave = async () => {
    const rec = recorder.current;
    if (!rec) return;
    setState("saving");
    const r = recognition.current;
    recognition.current = null;
    r?.stop();
    const done = new Promise<void>((resolve) => (rec.onstop = () => resolve()));
    rec.stop();
    rec.stream.getTracks().forEach((t) => t.stop());
    await done;
    const blob = new Blob(chunks.current, { type: rec.mimeType || "audio/webm" });
    const courseId = course === "none" ? null : course;
    try {
      let audioId: string | null = null;
      const mime = documentMimeType("lecture.webm", blob.type);
      if (blob.size > 0 && mime) {
        const doc = await repo.create("documents", { title: `${title} (recording)`, kind: "recording", course_id: courseId, file_name: `${title}.${mime === "audio/mp4" ? "m4a" : mime === "audio/ogg" ? "ogg" : "webm"}`, mime_type: mime, size_bytes: blob.size, status: "uploading" });
        const path = await repo.uploadDocumentFile(doc.id, blob, doc.file_name ?? "lecture.webm");
        await repo.update("documents", doc.id, { file_path: path, status: "ready" });
        audioId = doc.id;
      }
      const content = lectureNote(title, markers, notes, transcript);
      const note = await repo.create("notes", { title, course_id: courseId, content, content_text: richTextToPlain(content), tags: ["lecture"] });
      const lecture = await repo.create("lectures", { title, course_id: courseId, lecture_date: ws.clock.date, audio_document_id: audioId, note_id: note.id, duration_seconds: Math.min(43200, elapsed), transcript: transcript || null, markers });
      await qc.invalidateQueries({ queryKey: ["entity"] });
      toast.success("Lecture saved");
      router.push(`/lectures/${lecture.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
      setState("paused");
    }
  };

  const recording = state === "recording" || state === "paused";
  return (
    <div className="grid gap-6">
      <PageHeader title="Record a lecture" description="Audio stays private in your library. Ask your lecturer first and follow your university's recording policy." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="lec-title" label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </Field>
        <Field id="lec-course" label="Course">
          <Select value={course} onValueChange={setCourse}>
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
      </div>
      <section aria-label="Recorder" className="grid justify-items-center gap-4 rounded-xl border border-border bg-surface p-6">
        <p className={cn("font-mono text-[44px] font-medium tabular", state === "recording" && "text-danger")} role="timer" aria-label={`Recorded ${clock(elapsed)}`}>
          {clock(elapsed)}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {state === "idle" ? (
            <Button size="lg" onClick={() => void start()}>
              <Mic /> Start recording
            </Button>
          ) : null}
          {state === "recording" ? (
            <Button size="lg" variant="secondary" onClick={pause}>
              <Pause /> Pause
            </Button>
          ) : null}
          {state === "paused" ? (
            <Button size="lg" variant="secondary" onClick={resume}>
              <Play /> Resume
            </Button>
          ) : null}
          {recording ? (
            <Button size="lg" onClick={() => void stopAndSave()}>
              <Square /> Stop and save
            </Button>
          ) : null}
          {state === "saving" ? <p className="text-[13px] text-muted-foreground">Saving…</p> : null}
        </div>
        {state === "idle" ? (
          <div className="flex max-w-xl items-start gap-3">
            <Switch id="lec-live" checked={live} onCheckedChange={setLive} disabled={!SR} />
            <Label htmlFor="lec-live" className="text-[12.5px] leading-snug font-normal text-muted-foreground">
              {SR ? "Live transcript using your browser's speech recognition. In Chrome this sends the audio to Google's speech service; Academia never sends it anywhere." : "Live transcripts aren't supported in this browser."}
            </Label>
          </div>
        ) : null}
      </section>
      {recording ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="grid content-start gap-3" aria-labelledby="mk-h">
            <h2 id="mk-h" className="text-[13.5px] font-medium">
              Mark this moment
            </h2>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Optional label, e.g. 'definition of entropy'" aria-label="Moment label" maxLength={200} />
            <div className="flex flex-wrap gap-2">
              {(Object.keys(MARKER_LABEL) as LectureMarker["kind"][]).map((k) => {
                const Icon = MARKER_ICON[k];
                return (
                  <Button key={k} variant="secondary" size="sm" onClick={() => mark(k)}>
                    <Icon /> {MARKER_LABEL[k]}
                  </Button>
                );
              })}
            </div>
            <ul className="grid gap-1 text-[13px]" aria-label="Moments">
              {markers.map((m, i) => (
                <li key={i} className="flex gap-2">
                  <span className="font-mono text-muted-foreground tabular">{clock(m.t)}</span> {m.label}
                </li>
              ))}
            </ul>
          </section>
          <section className="grid content-start gap-2" aria-labelledby="ln-h">
            <h2 id="ln-h" className="text-[13.5px] font-medium">
              Notes
            </h2>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={10} aria-label="Lecture notes" placeholder="Type as you listen…" />
            <Button variant="ghost" size="sm" className="w-fit" onClick={() => setNotes((n) => `${n}${n && !n.endsWith("\n") ? "\n" : ""}[${clock(elapsed)}] `)}>
              Insert timestamp
            </Button>
            {live ? (
              <div className="grid gap-1 rounded-md border border-border bg-surface-hover/50 p-2 text-[12px]" aria-live="polite">
                <p className="font-medium">Live transcript</p>
                <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-muted-foreground">
                  {transcript}
                  {interim ? <span className="italic"> {interim}</span> : null}
                </p>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}

export function LecturePage({ id }: { id: string }) {
  const ws = useWorkspace();
  const router = useRouter();
  const repo = useRepository();
  const qc = useQueryClient();
  const aiReady = useAiReady();
  const lectures = useEntities("lectures");
  const docs = useEntities("documents");
  const notes = useEntities("notes");
  const m = useEntityMutations("lectures");
  const lecture = lectures.data?.find((l) => l.id === id);
  const audioDoc = docs.data?.find((d) => d.id === lecture?.audio_document_id);
  const audio = useDocumentUrl(audioDoc?.file_path ?? null);
  const player = React.useRef<HTMLAudioElement>(null);
  const [summary, setSummary] = React.useState<Advice | "loading" | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  if (lectures.isPending) return <Skeleton className="h-96" />;
  if (!lecture) return <EmptyState icon={Presentation} title="Lecture not found" action={<Button asChild variant="secondary"><Link href="/lectures">Lectures</Link></Button>} />;
  const note = notes.data?.find((n) => n.id === lecture.note_id);
  const course = ws.courses.find((c) => c.id === lecture.course_id);
  const seek = (t: number) => {
    if (player.current) {
      player.current.currentTime = t;
      void player.current.play().catch(() => undefined);
    }
  };

  const summarise = async () => {
    setSummary("loading");
    try {
      const facts = [`Lecture: ${lecture.title}${course ? ` (${course.name})` : ""}`, ...lecture.markers.map((mk) => `Moment ${clock(mk.t)} ${mk.kind}: ${mk.label}`), note ? `Notes:\n${note.content_text.slice(0, 15000)}` : "", lecture.transcript ? `Transcript:\n${lecture.transcript.slice(0, 20000)}` : ""].filter(Boolean).join("\n");
      const res = await adviceWithAi<Advice>({ kind: "lecture", facts });
      setSummary(res.data);
      await repo.create("ai_usage", { feature: "lecture_summary", model: res.model || "unknown", input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens }).catch(() => undefined);
    } catch (e) {
      setSummary(null);
      toast.error(errorMessage(e));
    }
  };

  const addSummaryToNote = async () => {
    if (!note || !summary || summary === "loading") return;
    const content = note.content as RichNode;
    const next: RichNode = {
      type: "doc",
      content: [
        ...(content.content ?? []),
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Summary (AI, check against the lecture)" }] },
        { type: "paragraph", content: [{ type: "text", text: summary.headline }] },
        { type: "bulletList", content: summary.points.map((pt) => ({ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: pt }] }] })) },
      ],
    };
    await repo.update("notes", note.id, { content: next, content_text: richTextToPlain(next) });
    await qc.invalidateQueries({ queryKey: entityKey("notes") });
    toast.success("Summary added to the lecture note");
  };

  return (
    <div className="grid gap-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
        <Link href={course ? `/courses/${course.id}?tab=lectures` : "/lectures"}>← {course ? course.name : "Lectures"}</Link>
      </Button>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{lecture.title}</h1>
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {formatDate(lecture.lecture_date)}
            {lecture.duration_seconds ? ` · ${clock(lecture.duration_seconds)}` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          {note ? (
            <Button asChild>
              <Link href={`/notes/${note.id}`}>
                <NotebookPen /> Open notes
              </Link>
            </Button>
          ) : null}
          <Button variant="ghost" size="icon" aria-label="Delete lecture" onClick={() => setDeleting(true)}>
            <Trash2 />
          </Button>
        </div>
      </div>
      {audio.url ? (
        <audio ref={player} controls src={audio.url} className="w-full" aria-label="Lecture recording" />
      ) : lecture.audio_document_id ? (
        <Skeleton className="h-12" />
      ) : (
        <p className="text-[12.5px] text-muted-foreground">No recording stored for this lecture.</p>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="grid content-start gap-2" aria-labelledby="mom-h">
          <h2 id="mom-h" className="text-[13.5px] font-medium">
            Moments
          </h2>
          {lecture.markers.length ? (
            <ul className="grid gap-1">
              {lecture.markers.map((mk, i) => {
                const Icon = MARKER_ICON[mk.kind];
                return (
                  <li key={i}>
                    <button type="button" onClick={() => seek(mk.t)} disabled={!audio.url} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-surface-hover disabled:hover:bg-transparent">
                      <Icon className="size-3.5 text-muted-foreground" />
                      <span className="font-mono text-muted-foreground tabular">{clock(mk.t)}</span>
                      {mk.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-[12.5px] text-subtle-foreground">No moments marked.</p>
          )}
        </section>
        <section className="grid content-start gap-2" aria-labelledby="sum-h">
          <h2 id="sum-h" className="text-[13.5px] font-medium">
            Summary
          </h2>
          {aiReady ? (
            summary && summary !== "loading" ? (
              <div className="grid gap-1.5 text-[13px]">
                <p className="font-medium">{summary.headline}</p>
                <ul className="grid gap-1 text-muted-foreground">
                  {summary.points.map((x, i) => (
                    <li key={i}>• {x}</li>
                  ))}
                </ul>
                <p className="text-[11px] text-subtle-foreground">Written by AI from your notes, moments and transcript.</p>
                {note ? (
                  <Button size="sm" variant="secondary" className="w-fit" onClick={() => void addSummaryToNote()}>
                    Add to the lecture note
                  </Button>
                ) : null}
              </div>
            ) : (
              <Button size="sm" variant="secondary" className="w-fit" disabled={summary === "loading"} onClick={() => void summarise()}>
                <Bot /> {summary === "loading" ? "Summarising…" : "Summarise with AI"}
              </Button>
            )
          ) : (
            <p className="text-[12.5px] text-subtle-foreground">AI summaries aren&apos;t available (not set up or turned off).</p>
          )}
        </section>
      </div>
      {lecture.transcript ? (
        <details className="rounded-lg border border-border bg-surface p-4 text-[13px]">
          <summary className="cursor-pointer font-medium">Transcript (automatic — may contain errors)</summary>
          <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{lecture.transcript}</p>
        </details>
      ) : null}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        destructive
        title="Delete this lecture?"
        description="The recording stays in your Library and the notes stay in Notes; delete them there if you no longer need them."
        confirmLabel="Delete"
        onConfirm={async () => {
          await m.remove.mutateAsync(lecture.id);
          router.push("/lectures");
        }}
      />
    </div>
  );
}

export type { Lecture };
