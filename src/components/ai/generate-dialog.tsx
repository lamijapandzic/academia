"use client";

import * as React from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useRepository } from "@/lib/data/provider";
import { errorMessage } from "@/lib/data/hooks";
import { generateWithAi } from "@/lib/ai/client";
import type { GeneratedFlashcards, GeneratedQuestions } from "@/lib/domain/ai-import";
import { AiUnavailable, useAiReady, useScopeSources } from "./tutor-chat";

type Kind = "flashcards" | "questions";
type Item<K extends Kind> = K extends "flashcards" ? GeneratedFlashcards["cards"][number] : GeneratedQuestions["questions"][number];

/** Generates flashcards or questions from one note or document; the student ticks which proposals to keep. */
export function GenerateDialog<K extends Kind>({
  kind,
  open,
  onOpenChange,
  courseId,
  onAccept,
}: {
  kind: K;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  courseId: string | null;
  onAccept: (items: Item<K>[]) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" /> Generate {kind === "flashcards" ? "flashcards" : "practice questions"} with AI
          </DialogTitle>
          <DialogDescription>Choose one of your notes or documents. The AI proposes items from it; you choose which to add. Check them — AI can make mistakes.</DialogDescription>
        </DialogHeader>
        {open ? <GenerateFlow kind={kind} courseId={courseId} onAccept={onAccept} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function GenerateFlow<K extends Kind>({ kind, courseId, onAccept, onDone }: { kind: K; courseId: string | null; onAccept: (items: Item<K>[]) => Promise<void>; onDone: () => void }) {
  const ready = useAiReady();
  const repo = useRepository();
  const { sources } = useScopeSources({ courseId });
  const [sourceId, setSourceId] = React.useState(sources[0]?.id ?? "");
  const [count, setCount] = React.useState("10");
  const [style, setStyle] = React.useState<"mixed" | "basic" | "cloze">("mixed");
  const [busy, setBusy] = React.useState(false);
  const [items, setItems] = React.useState<Item<K>[] | null>(null);
  const [keep, setKeep] = React.useState<boolean[]>([]);

  if (!ready) return <AiUnavailable compact />;
  if (!sources.length) return <p className="text-[13px] text-muted-foreground">Add a note, or upload a searchable document, {courseId ? "for this course " : ""}first.</p>;
  const source = sources.find((s) => s.id === sourceId) ?? sources[0]!;

  const run = async () => {
    setBusy(true);
    try {
      const res = await generateWithAi<GeneratedFlashcards | GeneratedQuestions>({ kind, title: source.title, text: source.text.slice(0, 40000), count: Number(count), style: kind === "flashcards" ? style : undefined });
      const list = (kind === "flashcards" ? (res.data as GeneratedFlashcards).cards : (res.data as GeneratedQuestions).questions) as Item<K>[];
      setItems(list);
      setKeep(list.map(() => true));
      await repo.create("ai_usage", { feature: kind === "flashcards" ? "flashcard_generation" : "question_generation", model: res.model || "unknown", input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens }).catch(() => undefined);
      if (!list.length) toast.message("No items could be generated from that source.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!items)
    return (
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <Field id="gen-source" label="Source">
          <Select value={source.id} onValueChange={setSourceId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sources.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.kind === "note" ? "Note · " : "Document · "}
                  {s.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="gen-count" label="How many (up to)">
            <Input type="number" min={1} max={25} value={count} onChange={(e) => setCount(e.target.value)} className="tabular" />
          </Field>
          {kind === "flashcards" ? (
            <Field id="gen-style" label="Card style">
              <Select value={style} onValueChange={(v) => setStyle(v as typeof style)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mixed">Mixed</SelectItem>
                  <SelectItem value="basic">Question and answer</SelectItem>
                  <SelectItem value="cloze">Cloze deletions</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          ) : null}
        </div>
        <p className="text-[12px] text-muted-foreground">The text of “{source.title}” ({Math.min(source.text.length, 40000).toLocaleString("en")} characters) is sent to the AI service.</p>
        <DialogFooter>
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Sparkles />} {busy ? "Generating…" : "Generate"}
          </Button>
        </DialogFooter>
      </form>
    );

  const chosen = items.filter((_, i) => keep[i]);
  return (
    <div className="grid gap-3">
      <ul className="grid gap-2" aria-label="Proposals">
        {items.map((it, i) => {
          const label = "front" in it ? it.front : it.prompt;
          const detail = "front" in it ? it.back : `${it.kind.replace("_", " ")}${"explanation" in it && it.explanation ? ` · ${it.explanation.slice(0, 120)}` : ""}`;
          return (
            <li key={i} className="flex items-start gap-2.5 rounded-lg border border-border p-2.5 text-[13px]">
              <Checkbox checked={keep[i] ?? false} onCheckedChange={(v) => setKeep((k) => k.map((x, j) => (j === i ? v === true : x)))} aria-label={`Keep: ${label.slice(0, 80)}`} className="mt-0.5" />
              <div className="grid min-w-0 gap-0.5">
                <p className="whitespace-pre-wrap">{label}</p>
                {detail ? <p className="text-[12px] whitespace-pre-wrap text-muted-foreground">{detail}</p> : null}
              </div>
            </li>
          );
        })}
      </ul>
      <DialogFooter>
        <Button variant="secondary" onClick={() => setItems(null)}>
          Back
        </Button>
        <Button
          disabled={!chosen.length || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onAccept(chosen);
              onDone();
            } catch (e) {
              toast.error(errorMessage(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Add {chosen.length}
        </Button>
      </DialogFooter>
    </div>
  );
}
