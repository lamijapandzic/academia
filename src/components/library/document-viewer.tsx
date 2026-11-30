"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, FileText, Minus, NotebookPen, Pencil, Plus } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { NewNoteDialog } from "@/components/notes/notes-view";
import { useEntities } from "@/lib/data/hooks";
import { DOCUMENT_KIND_LABEL, formatBytes, viewerFor } from "@/lib/domain/documents";
import type { LibraryDocument } from "@/lib/domain/types";
import { loadPdfJs } from "@/lib/documents/pdf";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { DocumentDialog } from "./library-view";
import { useDocumentUrl } from "./use-documents";

export function DocumentViewerPage() {
  const { documentId } = useParams<{ documentId: string }>();
  const docs = useEntities("documents");
  const notes = useEntities("notes");
  const ws = useWorkspace();
  const doc = docs.data?.find((d) => d.id === documentId);
  const file = useDocumentUrl(doc?.file_path ?? null);
  const [editing, setEditing] = React.useState(false);
  const [newNote, setNewNote] = React.useState(false);

  if (docs.isPending) return <Skeleton className="h-96" />;
  if (!doc)
    return (
      <EmptyState
        icon={FileText}
        title="Document not found"
        action={
          <Button asChild variant="secondary">
            <Link href="/library">Library</Link>
          </Button>
        }
      />
    );
  const course = ws.courses.find((c) => c.id === doc.course_id);
  const related = (notes.data ?? []).filter((n) => n.document_id === doc.id);
  const viewer = viewerFor(doc.mime_type);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={course ? `/courses/${course.id}?tab=materials` : "/library"}>
            <ArrowLeft /> {course ? course.name : "Library"}
          </Link>
        </Button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => setNewNote(true)}>
            <NotebookPen /> New note
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
            <Pencil /> Details
          </Button>
          {file.url ? (
            <>
              <Button asChild variant="secondary" size="sm">
                <a href={file.url} download={doc.file_name ?? doc.title}>
                  <Download /> Download
                </a>
              </Button>
              <Button asChild variant="ghost" size="sm">
                <a href={file.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink /> Open in new tab
                </a>
              </Button>
            </>
          ) : null}
        </div>
      </div>
      <div>
        <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.02em]">{doc.title}</h1>
        <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
          <Badge variant="outline">{DOCUMENT_KIND_LABEL[doc.kind]}</Badge>
          <span className="tabular">{formatBytes(doc.size_bytes)}</span>
          {doc.page_count ? <span className="tabular">{doc.page_count} page{doc.page_count === 1 ? "" : "s"}</span> : null}
          {doc.error ? <span className="text-warning">{doc.error}</span> : null}
        </p>
        {related.length ? (
          <p className="mt-2 flex flex-wrap gap-2 text-[12.5px]">
            <span className="text-muted-foreground">Notes:</span>
            {related.map((n) => (
              <Link key={n.id} href={`/notes/${n.id}`} className="text-primary hover:underline">
                {n.title}
              </Link>
            ))}
          </p>
        ) : null}
      </div>

      {doc.status !== "ready" ? (
        <EmptyState
          icon={FileText}
          title={doc.status === "failed" ? "This upload failed" : "Still processing"}
          description={doc.error ?? "Reload in a moment."}
        />
      ) : file.loading ? (
        <Skeleton className="h-[70vh]" />
      ) : file.error || !file.url ? (
        <EmptyState icon={FileText} title="The file can't be opened" description={file.error ?? "It may have been removed."} />
      ) : viewer === "pdf" ? (
        <PdfViewer url={file.url} title={doc.title} />
      ) : viewer === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- private signed/blob URL, not an optimisable static asset
        <img src={file.url} alt={doc.title} className="border-border max-h-[80vh] w-auto max-w-full rounded-lg border object-contain" />
      ) : viewer === "audio" ? (
        <audio controls preload="metadata" src={file.url} className="w-full" aria-label={doc.title} />
      ) : viewer === "text" ? (
        <TextViewer doc={doc} url={file.url} />
      ) : (
        <EmptyState
          icon={FileText}
          title="Preview isn't available for this file type"
          description="Download it to open in Word or PowerPoint."
          action={
            <Button asChild>
              <a href={file.url} download={doc.file_name ?? doc.title}>
                <Download /> Download
              </a>
            </Button>
          }
        />
      )}
      <DocumentDialog doc={editing ? doc : null} onClose={() => setEditing(false)} />
      <NewNoteDialog
        open={newNote}
        onOpenChange={setNewNote}
        defaultTitle={`Notes on ${doc.title}`}
        defaultCourseId={doc.course_id}
        documentId={doc.id}
      />
    </div>
  );
}

export function TextViewer({ doc, url }: { doc: LibraryDocument; url: string }) {
  const [text, setText] = React.useState<string | null>(doc.extracted_text);
  React.useEffect(() => {
    let cancelled = false;
    fetch(url)
      .then((r) => r.text())
      .then((t) => !cancelled && setText(t))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [url]);
  return (
    <pre className="border-border bg-surface max-h-[75vh] overflow-auto rounded-lg border p-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
      {text ?? ""}
    </pre>
  );
}

/** Canvas PDF viewer: pages render lazily as they scroll into view. */
export function PdfViewer({ url, title, jump }: { url: string; title: string; /** Scroll to a page whenever `at` changes (e.g. a citation was clicked). */ jump?: { page: number; at: number } | null }) {
  const [pdf, setPdf] = React.useState<PDFDocumentProxy | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [scale, setScale] = React.useState(1.25);
  const [page, setPage] = React.useState(1);
  const container = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    loadPdfJs()
      .then((pdfjs) => {
        const t = pdfjs.getDocument({ url });
        task = t;
        return t.promise;
      })
      .then((d) => !cancelled && setPdf(d))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : "This PDF couldn't be opened"));
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [url]);

  React.useEffect(() => {
    if (!jump || !pdf) return;
    const target = Math.min(Math.max(1, jump.page), pdf.numPages);
    container.current?.querySelector(`[data-page="${target}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [jump, pdf]);

  const goTo = (n: number) => {
    const target = Math.min(Math.max(1, n), pdf?.numPages ?? 1);
    container.current?.querySelector(`[data-page="${target}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setPage(target);
  };

  if (error) return <EmptyState icon={FileText} title="This PDF couldn't be displayed" description={error} />;
  if (!pdf) return <Skeleton className="h-[70vh]" />;
  return (
    <div className="grid gap-2">
      <div
        role="toolbar"
        aria-label="PDF controls"
        className="border-border bg-surface/95 sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border px-2 py-1.5 backdrop-blur"
      >
        <Button size="sm" variant="ghost" onClick={() => goTo(page - 1)} disabled={page <= 1}>
          Previous
        </Button>
        <label className="flex items-center gap-1.5 text-[12.5px]">
          Page
          <Input
            type="number"
            min={1}
            max={pdf.numPages}
            value={page}
            onChange={(e) => goTo(Number(e.target.value) || 1)}
            className="tabular h-7 w-16 text-center"
            aria-label="Page number"
          />
          <span className="text-muted-foreground tabular">of {pdf.numPages}</span>
        </label>
        <Button size="sm" variant="ghost" onClick={() => goTo(page + 1)} disabled={page >= pdf.numPages}>
          Next
        </Button>
        <span className="ml-auto flex items-center gap-1">
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Zoom out"
            onClick={() => setScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)))}
          >
            <Minus />
          </Button>
          <span className="tabular w-12 text-center font-mono text-[12px]">{Math.round(scale * 100)}%</span>
          <Button size="icon-xs" variant="ghost" aria-label="Zoom in" onClick={() => setScale((s) => Math.min(3, +(s + 0.25).toFixed(2)))}>
            <Plus />
          </Button>
        </span>
      </div>
      <div
        ref={container}
        className="bg-surface-hover grid max-h-[78vh] justify-items-center gap-4 overflow-auto rounded-lg p-4"
        aria-label={`${title} — ${pdf.numPages} pages`}
      >
        {Array.from({ length: pdf.numPages }, (_, i) => (
          <PdfPage key={i + 1} pdf={pdf} number={i + 1} scale={scale} onVisible={setPage} />
        ))}
      </div>
    </div>
  );
}

function PdfPage({
  pdf,
  number,
  scale,
  onVisible,
}: {
  pdf: PDFDocumentProxy;
  number: number;
  scale: number;
  onVisible: (n: number) => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = React.useState(number <= 2);
  const [size, setSize] = React.useState<{ w: number; h: number }>({ w: 612 * scale, h: 792 * scale });

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          if (entry.intersectionRatio > 0.4) onVisible(number);
        }
      },
      { rootMargin: "400px 0px", threshold: [0, 0.4] },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [number, onVisible]);

  React.useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    void pdf.getPage(number).then((p) => {
      if (cancelled || !canvas.current) return;
      const viewport = p.getViewport({ scale });
      const ratio = window.devicePixelRatio || 1;
      const c = canvas.current;
      c.width = Math.floor(viewport.width * ratio);
      c.height = Math.floor(viewport.height * ratio);
      c.style.width = `${viewport.width}px`;
      c.style.height = `${viewport.height}px`;
      setSize({ w: viewport.width, h: viewport.height });
      task = p.render({ canvas: c, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
      task.promise.catch(() => undefined);
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [pdf, number, scale, visible]);

  return (
    <div ref={ref} data-page={number} className="relative bg-white shadow-sm" style={{ width: size.w, height: size.h }}>
      <canvas ref={canvas} role="img" aria-label={`Page ${number}`} />
    </div>
  );
}
