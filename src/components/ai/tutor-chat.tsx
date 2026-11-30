"use client";

import * as React from "react";
import Link from "next/link";
import { Bot, FileText, Lightbulb, MessageSquarePlus, NotebookPen, SendHorizontal, Square, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/input";
import { useRepository } from "@/lib/data/provider";
import { errorMessage, useEntities, useEntityMutations, usePreferences } from "@/lib/data/hooks";
import { streamChat, useAiStatus } from "@/lib/ai/client";
import { buildCitations, selectContext, type SourceText } from "@/lib/domain/retrieval";
import type { AiCitation, AiConversation, AiMessage, AiMode } from "@/lib/domain/types";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RichAnswer } from "./rich-answer";

export interface TutorScope {
  courseId?: string | null;
  documentId?: string | null;
}

/** Sources the tutor may draw on for a scope: the course's notes and searchable documents, or one document. */
export function useScopeSources(scope: TutorScope): { sources: SourceText[]; loading: boolean } {
  const notes = useEntities("notes");
  const docs = useEntities("documents");
  const sources = React.useMemo(() => {
    const n = (notes.data ?? []).filter((x) => !x.is_archived);
    const d = (docs.data ?? []).filter((x) => x.status === "ready" && x.extracted_text);
    const pickedDocs = scope.documentId ? d.filter((x) => x.id === scope.documentId) : scope.courseId ? d.filter((x) => x.course_id === scope.courseId) : d;
    const pickedNotes = scope.documentId ? n.filter((x) => x.document_id === scope.documentId) : scope.courseId ? n.filter((x) => x.course_id === scope.courseId) : n;
    return [
      ...pickedDocs.map((x) => ({ id: x.id, kind: "document" as const, title: x.title, text: x.extracted_text ?? "" })),
      ...pickedNotes.map((x) => ({ id: x.id, kind: "note" as const, title: x.title, text: `${x.title}\n${x.content_text}` })),
    ];
  }, [notes.data, docs.data, scope.courseId, scope.documentId]);
  return { sources, loading: notes.isPending || docs.isPending };
}

export function AiUnavailable({ compact }: { compact?: boolean }) {
  const status = useAiStatus();
  const repo = useRepository();
  const prefs = usePreferences();
  if (status.isPending) return <Skeleton className="h-24" />;
  const s = status.data;
  if (prefs.data?.ai_enabled === false)
    return (
      <EmptyState
        compact={compact}
        icon={Bot}
        title="AI features are turned off"
        description="You switched them off in Settings → Data & privacy. Nothing is sent to an AI service."
        action={
          <Button asChild variant="secondary">
            <Link href="/settings?tab=data">Open settings</Link>
          </Button>
        }
      />
    );
  if (s?.configured && !(s.requiresAccount && repo.mode === "local")) return null;
  return (
    <EmptyState
      compact={compact}
      icon={Bot}
      title={!s?.configured ? "AI isn't set up on this server" : "Sign in to use AI"}
      description={
        !s?.configured
          ? "AI features need an Anthropic API key on the server (ANTHROPIC_API_KEY). Everything else in Academia works without it — nothing is sent to an AI service."
          : "This server only offers AI to signed-in accounts. Browser-only workspaces can't use it."
      }
    />
  );
}

export function useAiReady(): boolean {
  const status = useAiStatus();
  const repo = useRepository();
  const prefs = usePreferences();
  return Boolean(prefs.data?.ai_enabled !== false && status.data?.configured && !(status.data.requiresAccount && repo.mode === "local"));
}

export function TutorChat({
  scope,
  baseMode = "tutor",
  course,
  onCite,
  className,
}: {
  scope: TutorScope;
  baseMode?: Exclude<AiMode, "hint">;
  course: { name: string; code: string | null } | null;
  onCite?: (c: AiCitation) => void;
  className?: string;
}) {
  const ready = useAiReady();
  const repo = useRepository();
  const conversations = useEntities("ai_conversations");
  const messages = useEntities("ai_messages");
  const convM = useEntityMutations("ai_conversations");
  const { sources, loading } = useScopeSources(scope);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [hint, setHint] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [streaming, setStreaming] = React.useState<string | null>(null);
  const [pendingQuestion, setPendingQuestion] = React.useState<string | null>(null);
  const abort = React.useRef<AbortController | null>(null);
  const bottom = React.useRef<HTMLDivElement>(null);

  const mine = (conversations.data ?? [])
    .filter((c) => (scope.documentId ? c.document_id === scope.documentId : scope.courseId ? c.course_id === scope.courseId && !c.document_id : !c.course_id && !c.document_id))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const active = mine.find((c) => c.id === activeId) ?? null;
  const thread = (messages.data ?? []).filter((m) => m.conversation_id === active?.id).sort((a, b) => a.created_at.localeCompare(b.created_at));

  React.useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [thread.length, streaming]);

  const refresh = () => Promise.all([conversations.refetch(), messages.refetch()]);

  const send = async () => {
    const question = input.trim();
    if (!question || streaming != null) return;
    setInput("");
    setPendingQuestion(question);
    setStreaming("");
    const mode: AiMode = hint ? "hint" : baseMode;
    let conv: AiConversation | null = active;
    try {
      if (!conv) {
        conv = await repo.create("ai_conversations", { title: question.slice(0, 80), mode, course_id: scope.courseId ?? null, document_id: scope.documentId ?? null });
        setActiveId(conv.id);
      } else if (conv.mode !== mode) {
        conv = await repo.update("ai_conversations", conv.id, { mode });
      }
      const history = thread.slice(-20).map((m) => ({ role: m.role, content: m.content }));
      await repo.create("ai_messages", { conversation_id: conv.id, role: "user", content: question });
      const context = selectContext(sources, `${question}\n${history.at(-1)?.content ?? ""}`, { k: 8, budget: 14000 });
      abort.current = new AbortController();
      const result = await streamChat(
        {
          mode,
          course,
          sources: context.map((c) => ({ n: c.n, title: c.chunk.title, page: c.chunk.page, text: c.chunk.text.slice(0, 3000) })),
          messages: [...history, { role: "user", content: question }],
        },
        setStreaming,
        abort.current.signal,
      );
      const answer = result.refused ? "I can't help with that request." : result.text.trim() || "(No answer was returned.)";
      const { citations } = buildCitations(answer, context);
      await repo.create("ai_messages", { conversation_id: conv.id, role: "assistant", content: answer.slice(0, 40000), citations });
      await repo.update("ai_conversations", conv.id, { title: conv.title });
      if (result.usage && result.model) await repo.create("ai_usage", { feature: baseMode === "studio" ? "studio" : "tutor", model: result.model, input_tokens: result.usage.input_tokens, output_tokens: result.usage.output_tokens });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) toast.error(errorMessage(e));
      setInput(question);
    } finally {
      abort.current = null;
      setStreaming(null);
      setPendingQuestion(null);
      await refresh();
    }
  };

  if (!ready) return <AiUnavailable />;

  return (
    <div className={cn("grid min-h-0 gap-4 lg:grid-cols-[200px_minmax(0,1fr)]", className)}>
      <aside className="grid content-start gap-1" aria-label="Conversations">
        <Button variant="secondary" size="sm" className="mb-1 justify-start" onClick={() => setActiveId(null)}>
          <MessageSquarePlus /> New conversation
        </Button>
        {mine.map((c) => (
          <div key={c.id} className="group flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveId(c.id)}
              aria-current={c.id === active?.id}
              className={cn("min-w-0 flex-1 rounded-md px-2 py-1.5 text-left text-[12.5px] hover:bg-surface-hover", c.id === active?.id && "bg-surface-2 font-medium")}
            >
              <span className="block truncate">{c.title}</span>
              <span className="block text-[11px] text-subtle-foreground">{formatRelative(c.updated_at)}</span>
            </button>
            <Button variant="ghost" size="icon-xs" aria-label={`Delete conversation ${c.title}`} className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => convM.remove.mutate(c.id, { onSuccess: () => c.id === activeId && setActiveId(null) })}>
              <Trash2 />
            </Button>
          </div>
        ))}
      </aside>

      <section className="flex min-h-[420px] min-w-0 flex-col rounded-lg border border-border bg-surface" aria-label="Chat">
        <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-2.5">
          <p className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
            {loading ? "Loading sources…" : `${sources.length} source${sources.length === 1 ? "" : "s"}`}
            {!loading && !sources.length ? <Badge variant="warning">No notes or searchable documents yet</Badge> : null}
          </p>
          <div className="ml-auto flex items-center gap-2">
            <Switch id="hint-mode" checked={hint} onCheckedChange={setHint} />
            <Label htmlFor="hint-mode" className="flex items-center gap-1 text-[13px] font-normal">
              <Lightbulb className="size-3.5" /> Hint mode
            </Label>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
          {!thread.length && pendingQuestion == null ? (
            <div className="grid gap-2 py-6 text-center text-[13px] text-muted-foreground">
              <Bot className="mx-auto size-6" aria-hidden />
              <p>Ask about {scope.documentId ? "this document" : course ? course.name : "your notes and documents"}. Answers cite the excerpts they use.</p>
              <p className="text-[12px]">Hint mode guides you step by step instead of giving the answer.</p>
            </div>
          ) : null}
          {thread.map((m) => (
            <Bubble key={m.id} message={m} onCite={onCite} />
          ))}
          {pendingQuestion != null && !(thread.at(-1)?.role === "user" && thread.at(-1)?.content === pendingQuestion) ? (
            <Bubble message={{ role: "user", content: pendingQuestion, citations: [] }} />
          ) : null}
          {streaming != null ? (
            <div className="rounded-lg bg-surface-hover/60 px-3.5 py-2.5">{streaming ? <RichAnswer text={streaming} citations={[]} /> : <p className="text-[13px] text-muted-foreground">Thinking…</p>}</div>
          ) : null}
          <div ref={bottom} />
        </div>

        <form
          className="flex items-end gap-2 border-t border-border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            rows={2}
            maxLength={12000}
            placeholder={hint ? "Describe where you're stuck…" : "Ask a question…"}
            aria-label="Your question"
            className="min-h-[44px] flex-1 resize-none"
          />
          {streaming != null ? (
            <Button type="button" variant="secondary" size="icon" aria-label="Stop" onClick={() => abort.current?.abort()}>
              <Square />
            </Button>
          ) : (
            <Button type="submit" size="icon" aria-label="Send" disabled={!input.trim()}>
              <SendHorizontal />
            </Button>
          )}
        </form>
        <p className="px-3 pb-2 text-[11px] text-subtle-foreground">
          AI answers can be wrong — check them against your sources. Only the excerpts shown as citations and your messages are sent to the AI service.
        </p>
      </section>
    </div>
  );
}

function Bubble({ message, onCite }: { message: Pick<AiMessage, "role" | "content" | "citations">; onCite?: (c: AiCitation) => void }) {
  if (message.role === "user")
    return (
      <div className="ml-auto max-w-[85%] rounded-lg bg-primary-soft px-3.5 py-2 text-[14px] whitespace-pre-wrap">
        <span className="sr-only">You: </span>
        {message.content}
      </div>
    );
  const invalid = /\[\d+\?\]/.test(message.content);
  return (
    <div className="grid gap-2 rounded-lg bg-surface-hover/60 px-3.5 py-2.5">
      <span className="sr-only">Tutor: </span>
      <RichAnswer text={message.content} citations={message.citations} onCite={onCite} />
      {message.citations.length ? (
        <ul className="grid gap-1 border-t border-border pt-2" aria-label="Sources cited">
          {message.citations.map((c) => (
            <li key={c.n} className="flex items-start gap-2 text-[12px] text-muted-foreground">
              <span className="font-mono text-primary">[{c.n}]</span>
              {onCite ? (
                <button type="button" onClick={() => onCite(c)} className="text-left hover:text-foreground hover:underline">
                  {c.title}
                  {c.page ? `, p. ${c.page}` : ""}
                </button>
              ) : (
                <Link href={c.source_kind === "note" ? `/notes/${c.source_id}` : `/library/${c.source_id}`} className="flex items-center gap-1 hover:text-foreground hover:underline">
                  {c.source_kind === "note" ? <NotebookPen className="size-3" /> : <FileText className="size-3" />}
                  {c.title}
                  {c.page ? `, p. ${c.page}` : ""}
                </Link>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {invalid ? (
        <p className="flex items-center gap-1 text-[11.5px] text-warning">
          <TriangleAlert className="size-3" /> The answer cites a source number that wasn&apos;t provided.
        </p>
      ) : null}
    </div>
  );
}
