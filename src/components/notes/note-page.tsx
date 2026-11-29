"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { Editor } from "@tiptap/react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  Download,
  FileText,
  History,
  Link2,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  Save,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseDot } from "@/components/academic/course-dot";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage, useEntities, useEntityMutations } from "@/lib/data/hooks";
import { lineDiff, normaliseTitle, noteToMarkdown, resolveNoteLinks, richTextToPlain, wordCount } from "@/lib/domain/notes";
import type { Note, NoteVersion, RichNode } from "@/lib/domain/types";
import { formatRelative } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";
import { NoteEditor } from "./note-editor";
import { persistNote, useNoteSaver, type SaveStatus } from "./use-note-saver";
import { useCreateNote } from "./notes-view";
import { refreshWikiLinks } from "./editor-extensions";

export function NotePage() {
  const { noteId } = useParams<{ noteId: string }>();
  const notes = useEntities("notes");
  const note = notes.data?.find((n) => n.id === noteId);
  if (notes.isPending) return <Skeleton className="h-96" />;
  if (!note)
    return (
      <EmptyState
        icon={FileText}
        title="Note not found"
        description="It may have been deleted, or it belongs to another workspace."
        action={
          <Button asChild variant="secondary">
            <Link href="/notes">All notes</Link>
          </Button>
        }
      />
    );
  // Keyed by id so switching notes mounts a fresh editor with the right content.
  return <NoteWorkspace key={note.id} note={note} allNotes={notes.data ?? []} />;
}

function NoteWorkspace({ note, allNotes }: { note: Note; allNotes: Note[] }) {
  const ws = useWorkspace();
  const router = useRouter();
  const repo = useRepository();
  const qc = useQueryClient();
  const m = useEntityMutations("notes");
  const links = useEntities("note_links");
  const documents = useEntities("documents");
  const versions = useEntities("note_versions");
  const saver = useNoteSaver(note);
  const { create: createNote } = useCreateNote();
  const editorRef = React.useRef<Editor | null>(null);
  const [title, setTitle] = React.useState(note.title);
  const [content, setContent] = React.useState<RichNode>(note.content);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);

  const titles = React.useMemo(() => new Map(allNotes.filter((n) => !n.is_archived).map((n) => [normaliseTitle(n.title), n])), [allNotes]);
  const text = richTextToPlain(content);
  const queue = (t: string, c: RichNode) => saver.schedule({ title: t, content: c, content_text: richTextToPlain(c) });

  React.useEffect(() => {
    if (editorRef.current) refreshWikiLinks(editorRef.current);
  }, [titles]);

  const openLink = async (t: string) => {
    const target = titles.get(normaliseTitle(t));
    await saver.flush();
    if (target) router.push(`/notes/${target.id}`);
    else await createNote({ title: t, course_id: note.course_id });
  };

  const backlinks = (links.data ?? [])
    .filter((l) => l.target_note_id === note.id)
    .map((l) => allNotes.find((n) => n.id === l.source_note_id))
    .filter((n): n is Note => Boolean(n));
  const resolved = resolveNoteLinks({ id: note.id, content_text: text }, allNotes);
  const outgoing = resolved.targetIds.map((id) => allNotes.find((n) => n.id === id)).filter((n): n is Note => Boolean(n));
  const doc = documents.data?.find((d) => d.id === note.document_id);
  const course = ws.courses.find((c) => c.id === note.course_id);
  const noteVersions = (versions.data ?? []).filter((v) => v.note_id === note.id).sort((a, b) => b.created_at.localeCompare(a.created_at));

  const exportMarkdown = () => {
    const md = noteToMarkdown({ title, content });
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "note"}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const saveVersion = async () => {
    await saver.flush();
    try {
      await persistNote(
        repo,
        { ...note, title },
        { title, content, content_text: richTextToPlain(content) },
        { now: new Date(), reason: "manual" },
      );
      await qc.invalidateQueries({ queryKey: entityKey("note_versions") });
      toast.success("Version saved");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const restore = async (v: NoteVersion) => {
    await saver.flush();
    try {
      await persistNote(
        repo,
        note,
        { title: v.title, content: v.content, content_text: v.content_text },
        { now: new Date(), reason: "restore" },
      );
      setTitle(v.title);
      setContent(v.content);
      editorRef.current?.commands.setContent(v.content as object, { emitUpdate: false });
      await Promise.all(["notes", "note_versions", "note_links"].map((k) => qc.invalidateQueries({ queryKey: ["entity", k] })));
      setHistoryOpen(false);
      toast.success(`Restored the version from ${formatRelative(v.created_at)}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
      <div className="grid min-w-0 content-start gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href={course ? `/courses/${course.id}?tab=notes` : "/notes"} onClick={() => void saver.flush()}>
              <ArrowLeft /> {course ? course.name : "Notes"}
            </Link>
          </Button>
          <div className="ml-auto flex items-center gap-2">
            <SaveIndicator status={saver.status} error={saver.error} onRetry={() => void saver.flush()} />
            {note.is_archived ? <Badge variant="warning">Archived</Badge> : null}
            <Button variant="secondary" size="sm" onClick={() => setHistoryOpen(true)}>
              <History /> History
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Note actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => void saveVersion()}>
                  <Save /> Save a version now
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => m.update.mutate({ id: note.id, patch: { is_pinned: !note.is_pinned } })}>
                  {note.is_pinned ? <PinOff /> : <Pin />} {note.is_pinned ? "Unpin" : "Pin to top"}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={exportMarkdown}>
                  <Download /> Export as Markdown
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => window.print()}>
                  <FileText /> Print or save as PDF
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => m.update.mutate({ id: note.id, patch: { is_archived: !note.is_archived } })}>
                  {note.is_archived ? <ArchiveRestore /> : <Archive />} {note.is_archived ? "Restore from archive" : "Archive"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem className="text-danger" onSelect={() => setConfirmDelete(true)}>
                  <Trash2 /> Delete note
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            queue(e.target.value, content);
          }}
          aria-label="Note title"
          placeholder="Untitled"
          maxLength={200}
          className="placeholder:text-subtle-foreground w-full bg-transparent text-[28px] leading-tight font-semibold tracking-[-0.02em] outline-none"
        />

        <NoteEditor
          initialContent={note.content}
          editable={!note.is_archived}
          noteTitleExists={(t) => titles.has(normaliseTitle(t))}
          onOpenLink={(t) => void openLink(t)}
          onReady={(e) => {
            editorRef.current = e;
          }}
          onChange={(doc) => {
            setContent(doc);
            queue(title, doc);
          }}
        />
      </div>

      <aside className="grid content-start gap-6 text-[13px] lg:sticky lg:top-4 lg:self-start" aria-label="Note details">
        <section className="grid gap-2">
          <h2 className="text-muted-foreground text-[12px] font-medium">Course</h2>
          <Select
            value={note.course_id ?? "none"}
            onValueChange={(v) => m.update.mutate({ id: note.id, patch: { course_id: v === "none" ? null : v } })}
          >
            <SelectTrigger aria-label="Course">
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
          {doc ? (
            <Link href={`/library/${doc.id}`} className="text-primary flex items-center gap-1.5 hover:underline">
              <FileText className="size-3.5" /> {doc.title}
            </Link>
          ) : null}
        </section>

        <TagEditor tags={note.tags} onChange={(tags) => m.update.mutate({ id: note.id, patch: { tags } })} />

        <section className="grid gap-2">
          <h2 className="text-muted-foreground flex items-center gap-1.5 text-[12px] font-medium">
            <Link2 className="size-3.5" /> Linked from ({backlinks.length})
          </h2>
          {backlinks.length ? (
            <NoteLinkList notes={backlinks} />
          ) : (
            <p className="text-subtle-foreground text-[12px]">
              No other note links here yet. Type [[{title || "this note"}]] in another note.
            </p>
          )}
        </section>

        <section className="grid gap-2">
          <h2 className="text-muted-foreground text-[12px] font-medium">Links to ({outgoing.length})</h2>
          {outgoing.length ? (
            <NoteLinkList notes={outgoing} />
          ) : (
            <p className="text-subtle-foreground text-[12px]">Type [[ and a note title to link. Ctrl/⌘-click a link to open it.</p>
          )}
          {resolved.missing.length ? (
            <ul className="grid gap-1">
              {resolved.missing.map((t) => (
                <li key={t} className="flex items-center justify-between gap-2">
                  <span className="text-warning truncate" title="No note with this title">
                    {t}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      void createNote({ title: t, course_id: note.course_id, open: false }).then(() => toast.success(`Created “${t}”`))
                    }
                  >
                    <Plus /> Create
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <dl className="text-muted-foreground grid grid-cols-2 gap-2 text-[12px]">
          <dt>Words</dt>
          <dd className="tabular text-right font-mono">{wordCount(text)}</dd>
          <dt>Versions</dt>
          <dd className="tabular text-right font-mono">{noteVersions.length}</dd>
          <dt>Edited</dt>
          <dd className="text-right">{formatRelative(note.updated_at)}</dd>
        </dl>
      </aside>

      <VersionHistory
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        versions={noteVersions}
        currentText={`${title}\n${text}`}
        onRestore={restore}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        destructive
        title={`Delete “${title || "Untitled"}”?`}
        description="The note, its version history and its links are deleted. Notes that link to it keep their text."
        confirmLabel="Delete note"
        onConfirm={async () => {
          await m.remove.mutateAsync(note.id);
          router.push(course ? `/courses/${course.id}?tab=notes` : "/notes");
        }}
      />
    </div>
  );
}

function SaveIndicator({ status, error, onRetry }: { status: SaveStatus; error: string | null; onRetry: () => void }) {
  if (status === "error")
    return (
      <button type="button" onClick={onRetry} className="text-danger flex items-center gap-1 text-[12px]" title={error ?? undefined}>
        <TriangleAlert className="size-3.5" /> Not saved — retry
      </button>
    );
  return (
    <span className="text-subtle-foreground flex items-center gap-1 text-[12px]" role="status" aria-live="polite">
      {status === "saved" ? <Check className="size-3.5" /> : null}
      {status === "pending" || status === "saving" ? "Saving…" : status === "saved" ? "Saved" : ""}
    </span>
  );
}

function NoteLinkList({ notes }: { notes: Note[] }) {
  const ws = useWorkspace();
  return (
    <ul className="grid gap-1">
      {notes.map((n) => {
        const c = ws.courses.find((x) => x.id === n.course_id);
        return (
          <li key={n.id}>
            <Link href={`/notes/${n.id}`} className="hover:bg-surface-hover flex items-center gap-1.5 rounded-md px-1.5 py-1">
              {c ? <CourseDot color={c.color} /> : <FileText className="text-subtle-foreground size-3" />}
              <span className="truncate">{n.title}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function TagEditor({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = React.useState("");
  const add = () => {
    const t = draft.trim().replace(/^#/, "").slice(0, 40);
    if (t && !tags.includes(t) && tags.length < 20) onChange([...tags, t]);
    setDraft("");
  };
  return (
    <section className="grid gap-2">
      <h2 className="text-muted-foreground text-[12px] font-medium">Tags</h2>
      <div className="flex flex-wrap gap-1.5">
        {tags.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onChange(tags.filter((x) => x !== t))}
            className="border-border hover:border-danger hover:text-danger rounded-full border px-2 py-0.5 text-[12px]"
            aria-label={`Remove tag ${t}`}
          >
            #{t} ×
          </button>
        ))}
      </div>
      <Input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
        placeholder="Add a tag and press Enter"
        aria-label="Add tag"
        className="h-8 text-[13px]"
      />
    </section>
  );
}

function VersionHistory({
  open,
  onOpenChange,
  versions,
  currentText,
  onRestore,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  versions: NoteVersion[];
  currentText: string;
  onRestore: (v: NoteVersion) => Promise<void>;
}) {
  const [selected, setSelected] = React.useState<string | null>(null);
  const v = versions.find((x) => x.id === selected) ?? versions[0];
  const diff = v ? lineDiff(`${v.title}\n${v.content_text}`, currentText) : [];
  const changes = diff.filter((d) => d.type !== "same").length;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[min(640px,100vw)]">
        <div className="grid gap-4 p-5">
          <div>
            <SheetTitle className="text-[16px] font-semibold">Version history</SheetTitle>
            <SheetDescription className="text-muted-foreground text-[12.5px]">
              Snapshots are taken at most every ten minutes while you edit, and whenever you save a version or restore one. The 50 most
              recent automatic snapshots are kept.
            </SheetDescription>
          </div>
          {versions.length === 0 ? (
            <p className="text-muted-foreground text-[13px]">No versions yet — keep writing and one will be saved automatically.</p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
              <ul className="grid max-h-[70vh] content-start gap-1 overflow-y-auto" aria-label="Versions">
                {versions.map((x) => (
                  <li key={x.id}>
                    <button
                      type="button"
                      onClick={() => setSelected(x.id)}
                      aria-current={v?.id === x.id}
                      className={cn(
                        "hover:bg-surface-hover w-full rounded-md px-2 py-1.5 text-left text-[12.5px]",
                        v?.id === x.id && "bg-surface-2 font-medium",
                      )}
                    >
                      {formatRelative(x.created_at)}
                      <span className="text-subtle-foreground block text-[11px]">
                        {x.reason === "autosave" ? "Automatic" : x.reason === "manual" ? "Saved by you" : "Before restore"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {v ? (
                <div className="grid min-w-0 content-start gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-muted-foreground text-[12.5px]">
                      {changes ? `${changes} changed line${changes === 1 ? "" : "s"} compared with now` : "Identical to the current note"}
                    </p>
                    <Button size="sm" disabled={!changes} onClick={() => void onRestore(v)}>
                      Restore this version
                    </Button>
                  </div>
                  <pre
                    className="border-border bg-surface max-h-[60vh] overflow-auto rounded-lg border p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap"
                    aria-label="Differences"
                  >
                    {diff.map((d, i) => (
                      <span
                        key={i}
                        className={cn(
                          "block",
                          d.type === "added" && "bg-success/10 text-success",
                          d.type === "removed" && "bg-danger/10 text-danger line-through",
                        )}
                      >
                        {d.type === "added" ? "+ " : d.type === "removed" ? "− " : "  "}
                        {d.text || " "}
                      </span>
                    ))}
                  </pre>
                  <p className="text-subtle-foreground text-[11.5px]">
                    Red lines are in this version but not in the current note; green lines were added since.
                  </p>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
