"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Archive, NotebookPen, Pin, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { CourseDot } from "@/components/academic/course-dot";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { NOTE_TEMPLATES, notePreview, richTextToPlain, wordCount } from "@/lib/domain/notes";
import { searchItems } from "@/lib/domain/search";
import type { Note } from "@/lib/domain/types";
import { formatRelative } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";

export function useCreateNote() {
  const m = useEntityMutations("notes");
  const router = useRouter();
  return {
    pending: m.create.isPending,
    create: async (opts: { title: string; template?: string; course_id?: string | null; document_id?: string | null; open?: boolean }) => {
      const tpl = NOTE_TEMPLATES.find((t) => t.id === (opts.template ?? "blank")) ?? NOTE_TEMPLATES[0]!;
      const content = tpl.build();
      const note = await m.create.mutateAsync({
        title: opts.title.trim() || "Untitled",
        content,
        content_text: richTextToPlain(content),
        template: tpl.id === "blank" ? null : tpl.id,
        course_id: opts.course_id ?? null,
        document_id: opts.document_id ?? null,
      });
      if (opts.open !== false) router.push(`/notes/${note.id}`);
      return note;
    },
  };
}

export function NewNoteDialog(props: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultCourseId?: string | null;
  defaultTitle?: string;
  documentId?: string | null;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New note</DialogTitle>
          <DialogDescription>Start from a template — every section can be edited or deleted.</DialogDescription>
        </DialogHeader>
        {/* Remounted on every open so the fields start from the current defaults. */}
        {props.open ? <NewNoteForm {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function NewNoteForm({
  onOpenChange,
  defaultCourseId,
  defaultTitle = "",
  documentId,
}: {
  onOpenChange: (o: boolean) => void;
  defaultCourseId?: string | null;
  defaultTitle?: string;
  documentId?: string | null;
}) {
  const ws = useWorkspace();
  const { create, pending } = useCreateNote();
  const [title, setTitle] = React.useState(defaultTitle);
  const [template, setTemplate] = React.useState("lecture");
  const [courseId, setCourseId] = React.useState<string>(defaultCourseId ?? "none");
  const courses = ws.courses.filter((c) => !c.is_archived);

  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        await create({ title, template, course_id: courseId === "none" ? null : courseId, document_id: documentId ?? null });
        onOpenChange(false);
      }}
    >
      <Field id="note-title" label="Title">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Week 3 — Kinematics" autoFocus maxLength={200} />
      </Field>
      <Field id="note-course" label="Course" optional>
        <Select value={courseId} onValueChange={setCourseId}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No course</SelectItem>
            {courses.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.code ? `${c.code} · ` : ""}
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[13px] font-medium">Template</legend>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Template">
          {NOTE_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={template === t.id}
              onClick={() => setTemplate(t.id)}
              className={cn(
                "rounded-lg border px-3 py-2 text-left transition-colors",
                template === t.id ? "border-primary bg-primary-soft" : "border-border hover:bg-surface-hover",
              )}
            >
              <span className="block text-[13px] font-medium">{t.name}</span>
              <span className="text-muted-foreground block text-[12px]">{t.description}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create note"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function NotesView({ courseId, embedded }: { courseId?: string; embedded?: boolean }) {
  const ws = useWorkspace();
  const notes = useEntities("notes");
  const [query, setQuery] = React.useState("");
  const [course, setCourse] = React.useState<string>(courseId ?? "all");
  const [archived, setArchived] = React.useState(false);
  const params = useSearchParams();
  const [open, setOpen] = React.useState(() => !embedded && params.get("new") != null);

  const scoped = (notes.data ?? [])
    .filter((n) => (course === "all" ? true : course === "none" ? n.course_id == null : n.course_id === course))
    .filter((n) => n.is_archived === archived);
  const list: Note[] = query.trim()
    ? searchItems(
        scoped.map((n) => ({ kind: "note" as const, id: n.id, title: n.title, body: n.content_text, href: `/notes/${n.id}` })),
        query,
        200,
      ).map((h) => scoped.find((n) => n.id === h.id)!)
    : [...scoped].sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.updated_at.localeCompare(a.updated_at));
  const courseOf = (id: string | null) => ws.courses.find((c) => c.id === id);

  const header = (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search className="text-subtle-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search notes"
          aria-label="Search notes"
          className="pl-9"
        />
      </div>
      {!courseId ? (
        <Select value={course} onValueChange={setCourse}>
          <SelectTrigger className="sm:w-56" aria-label="Filter by course">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All courses</SelectItem>
            <SelectItem value="none">No course</SelectItem>
            {ws.courses.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      <div className="flex items-center gap-2">
        <Switch id="notes-archived" checked={archived} onCheckedChange={setArchived} />
        <Label htmlFor="notes-archived" className="text-[13px] font-normal">
          Archived
        </Label>
      </div>
    </div>
  );

  return (
    <div className="grid gap-6">
      {embedded ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-muted-foreground text-[13px]">Notes for this course. Link notes together with [[Note title]].</p>
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus /> New note
          </Button>
        </div>
      ) : (
        <PageHeader
          title="Notes"
          description="Rich notes with equations, tables, to-dos and [[links]] between notes. Changes save automatically, with version history."
          actions={
            <Button onClick={() => setOpen(true)}>
              <Plus /> New note
            </Button>
          }
        />
      )}
      {header}
      {notes.isPending ? (
        <Skeleton className="h-48" />
      ) : list.length === 0 ? (
        <EmptyState
          icon={archived ? Archive : NotebookPen}
          title={query ? "No notes match your search" : archived ? "No archived notes" : "No notes yet"}
          description={
            query
              ? "Try different words — search ignores case and diacritics."
              : archived
                ? "Archived notes appear here."
                : "Create a note from a template, or start with a blank page."
          }
          action={!query && !archived ? <Button onClick={() => setOpen(true)}>New note</Button> : undefined}
        />
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3" aria-label="Notes">
          {list.map((n) => {
            const c = courseOf(n.course_id);
            return (
              <li key={n.id}>
                <Link
                  href={`/notes/${n.id}`}
                  className="border-border bg-surface hover:border-border-strong hover:bg-surface-hover flex h-full flex-col gap-1.5 rounded-lg border p-3.5 transition-colors"
                >
                  <span className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 text-[14px] leading-snug font-medium">{n.title}</span>
                    {n.is_pinned ? <Pin className="text-primary size-3.5 shrink-0" aria-label="Pinned" /> : null}
                  </span>
                  <span className="text-muted-foreground line-clamp-2 text-[12.5px]">{notePreview(n.content_text) || "Empty note"}</span>
                  <span className="text-subtle-foreground mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11.5px]">
                    {c ? (
                      <span className="flex items-center gap-1.5">
                        <CourseDot color={c.color} /> {c.code ?? c.name}
                      </span>
                    ) : null}
                    <span>{formatRelative(n.updated_at)}</span>
                    <span className="tabular">{wordCount(n.content_text)} words</span>
                    {n.tags.slice(0, 3).map((t) => (
                      <Badge key={t} variant="outline">
                        {t}
                      </Badge>
                    ))}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <NewNoteDialog
        open={open}
        onOpenChange={setOpen}
        defaultCourseId={courseId ?? (course !== "all" && course !== "none" ? course : null)}
      />
    </div>
  );
}
