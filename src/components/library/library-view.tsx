"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  FileImage,
  FileText,
  FileType,
  Loader2,
  MoreHorizontal,
  NotebookPen,
  Pencil,
  Pin,
  PinOff,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseDot } from "@/components/academic/course-dot";
import { NewNoteDialog } from "@/components/notes/notes-view";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { ACCEPTED_DOCUMENT_TYPES, DOCUMENT_KIND_LABEL, formatBytes, isProcessing } from "@/lib/domain/documents";
import { searchItems } from "@/lib/domain/search";
import type { DocumentKind, LibraryDocument } from "@/lib/domain/types";
import { formatRelative } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";
import { useDeleteDocument, useUploadDocuments } from "./use-documents";

const ACCEPT = [...Object.keys(ACCEPTED_DOCUMENT_TYPES), ".md", ".markdown"].join(",");

function iconFor(mime: string | null) {
  if (mime === "application/pdf") return FileText;
  if (mime?.startsWith("image/")) return FileImage;
  return FileType;
}

export function LibraryView({ courseId, embedded }: { courseId?: string; embedded?: boolean }) {
  const ws = useWorkspace();
  const docs = useEntities("documents");
  const m = useEntityMutations("documents");
  const { upload, progress, clearProgress } = useUploadDocuments();
  const remove = useDeleteDocument();
  const input = React.useRef<HTMLInputElement>(null);
  const [drag, setDrag] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [course, setCourse] = React.useState(courseId ?? "all");
  const [kind, setKind] = React.useState<DocumentKind | "all">("all");
  const [editing, setEditing] = React.useState<LibraryDocument | null>(null);
  const [deleting, setDeleting] = React.useState<LibraryDocument | null>(null);
  const [noteFor, setNoteFor] = React.useState<LibraryDocument | null>(null);

  const scoped = (docs.data ?? [])
    .filter((d) => (course === "all" ? true : course === "none" ? d.course_id == null : d.course_id === course))
    .filter((d) => kind === "all" || d.kind === kind);
  const list = query.trim()
    ? searchItems(
        scoped.map((d) => ({
          kind: "document" as const,
          id: d.id,
          title: d.title,
          body: d.extracted_text ?? "",
          href: `/library/${d.id}`,
        })),
        query,
        200,
      ).map((h) => ({ doc: scoped.find((d) => d.id === h.id)!, snippet: h.snippet }))
    : [...scoped]
        .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned) || b.created_at.localeCompare(a.created_at))
        .map((doc) => ({ doc, snippet: null }));

  const onFiles = async (files: FileList | File[] | null) => {
    if (!files || !files.length) return;
    await upload([...files], { course_id: courseId ?? (course !== "all" && course !== "none" ? course : null) });
  };

  const active = progress.some((p) => p.state === "uploading" || p.state === "processing" || p.state === "queued");

  return (
    <div className="grid gap-6">
      {embedded ? null : (
        <PageHeader
          title="Library"
          description="Lecture slides, readings, syllabi and past papers in one place. Files stay private to you; PDF text is extracted in your browser so you can search inside documents."
          actions={
            <Button onClick={() => input.current?.click()}>
              <Upload /> Upload
            </Button>
          }
        />
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void onFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition-colors",
          drag ? "border-primary bg-primary-soft" : "border-border-strong bg-surface",
        )}
      >
        <Upload className="text-muted-foreground size-5" aria-hidden />
        <p className="text-[13.5px]">
          Drop files here or{" "}
          <button
            type="button"
            className="text-primary font-medium underline-offset-2 hover:underline"
            onClick={() => input.current?.click()}
          >
            choose files
          </button>
        </p>
        <p className="text-muted-foreground text-[12px]">PDF, images, text, Markdown, Word, PowerPoint and audio · up to 100 MB each</p>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          aria-label="Upload documents"
          onChange={(e) => void onFiles(e.target.files).then(() => (e.target.value = ""))}
        />
      </div>

      {progress.length ? (
        <section aria-label="Upload progress" className="border-border bg-surface grid gap-1.5 rounded-lg border p-3">
          {progress.map((p, i) => (
            <p key={i} className="flex items-center gap-2 text-[12.5px]">
              {p.state === "failed" ? (
                <AlertTriangle className="text-danger size-3.5" />
              ) : p.state === "done" ? (
                <span className="text-success">✓</span>
              ) : (
                <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />
              )}
              <span className="truncate">{p.name}</span>
              <span className={cn("text-muted-foreground ml-auto shrink-0", p.state === "failed" && "text-danger")}>
                {p.state === "failed"
                  ? p.error
                  : p.state === "processing"
                    ? "Extracting text…"
                    : p.state === "uploading"
                      ? "Uploading…"
                      : p.state === "done"
                        ? "Ready"
                        : "Waiting"}
              </span>
            </p>
          ))}
          {!active ? (
            <Button size="sm" variant="ghost" className="w-fit" onClick={clearProgress}>
              Dismiss
            </Button>
          ) : null}
        </section>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="text-subtle-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search titles and text inside documents"
            aria-label="Search documents"
            className="pl-9"
          />
        </div>
        {!courseId ? (
          <Select value={course} onValueChange={setCourse}>
            <SelectTrigger className="sm:w-52" aria-label="Filter by course">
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
        <Select value={kind} onValueChange={(v) => setKind(v as DocumentKind | "all")}>
          <SelectTrigger className="sm:w-40" aria-label="Filter by type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {Object.entries(DOCUMENT_KIND_LABEL).map(([k, l]) => (
              <SelectItem key={k} value={k}>
                {l}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {docs.isPending ? (
        <Skeleton className="h-40" />
      ) : list.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={query ? "No documents match" : "No documents yet"}
          description={
            query
              ? "Search covers titles and the text extracted from PDFs and text files."
              : "Upload lecture slides, readings or past papers to keep them next to your notes."
          }
        />
      ) : (
        <ul className="grid gap-2" aria-label="Documents">
          {list.map(({ doc: d, snippet }) => {
            const Icon = iconFor(d.mime_type);
            const c = ws.courses.find((x) => x.id === d.course_id);
            return (
              <li key={d.id} className="border-border bg-surface flex items-start gap-3 rounded-lg border p-3">
                <Icon className="text-muted-foreground mt-0.5 size-5 shrink-0" aria-hidden />
                <div className="grid min-w-0 flex-1 gap-1">
                  <Link href={`/library/${d.id}`} className="truncate text-[14px] font-medium hover:underline">
                    {d.title}
                  </Link>
                  <p className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                    <Badge variant="outline">{DOCUMENT_KIND_LABEL[d.kind]}</Badge>
                    {c ? (
                      <span className="flex items-center gap-1.5">
                        <CourseDot color={c.color} /> {c.code ?? c.name}
                      </span>
                    ) : null}
                    <span className="tabular">{formatBytes(d.size_bytes)}</span>
                    {d.page_count ? <span className="tabular">{d.page_count} page{d.page_count === 1 ? "" : "s"}</span> : null}
                    <span>{formatRelative(d.created_at)}</span>
                    {isProcessing(d) ? (
                      <Badge variant="info">
                        <Loader2 className="size-3 animate-spin motion-reduce:animate-none" />{" "}
                        {d.status === "uploading" ? "Uploading" : "Processing"}
                      </Badge>
                    ) : d.status === "failed" ? (
                      <Badge variant="danger">Failed</Badge>
                    ) : d.error ? (
                      <Badge variant="warning">Not searchable</Badge>
                    ) : null}
                  </p>
                  {snippet ? (
                    <p className="text-muted-foreground text-[12.5px]">
                      {snippet.text.slice(0, snippet.start)}
                      <mark className="bg-warning/20 text-foreground rounded-sm">{snippet.text.slice(snippet.start, snippet.end)}</mark>
                      {snippet.text.slice(snippet.end)}
                    </p>
                  ) : null}
                  {d.status === "failed" && d.error ? <p className="text-danger text-[12px]">{d.error}</p> : null}
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${d.title}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing(d)}>
                      <Pencil /> Edit details
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setNoteFor(d)}>
                      <NotebookPen /> New note about this
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => m.update.mutate({ id: d.id, patch: { is_pinned: !d.is_pinned } })}>
                      {d.is_pinned ? <PinOff /> : <Pin />} {d.is_pinned ? "Unpin" : "Pin"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-danger" onSelect={() => setDeleting(d)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}

      <DocumentDialog doc={editing} onClose={() => setEditing(null)} />
      <NewNoteDialog
        open={Boolean(noteFor)}
        onOpenChange={(o) => !o && setNoteFor(null)}
        defaultTitle={noteFor ? `Notes on ${noteFor.title}` : ""}
        defaultCourseId={noteFor?.course_id}
        documentId={noteFor?.id}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        destructive
        title={`Delete “${deleting?.title ?? ""}”?`}
        description="The file is deleted permanently. Notes about it are kept."
        confirmLabel="Delete"
        onConfirm={async () => {
          if (deleting) await remove(deleting);
        }}
      />
    </div>
  );
}

export function DocumentDialog({ doc, onClose }: { doc: LibraryDocument | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(doc)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Document details</DialogTitle>
          <DialogDescription>{doc?.file_name}</DialogDescription>
        </DialogHeader>
        {doc ? <DocumentForm key={doc.id} doc={doc} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function DocumentForm({ doc, onClose }: { doc: LibraryDocument; onClose: () => void }) {
  const ws = useWorkspace();
  const m = useEntityMutations("documents", { updated: "Document updated" });
  const [title, setTitle] = React.useState(doc.title);
  const [kind, setKind] = React.useState<DocumentKind>(doc.kind);
  const [course, setCourse] = React.useState(doc.course_id ?? "none");
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        await m.update.mutateAsync({ id: doc.id, patch: { title, kind, course_id: course === "none" ? null : course } });
        onClose();
      }}
    >
      <Field id="doc-title" label="Title">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="doc-kind" label="Type">
          <Select value={kind} onValueChange={(v) => setKind(v as DocumentKind)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(DOCUMENT_KIND_LABEL).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="doc-course" label="Course">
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
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save</Button>
      </DialogFooter>
    </form>
  );
}
