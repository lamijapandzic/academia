"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FileText, Library } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { PdfViewer, TextViewer } from "@/components/library/document-viewer";
import { useDocumentUrl } from "@/components/library/use-documents";
import { useEntities } from "@/lib/data/hooks";
import { viewerFor } from "@/lib/domain/documents";
import type { AiCitation } from "@/lib/domain/types";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { TutorChat } from "./tutor-chat";

/** Document on one side, a source-grounded assistant on the other. Citations jump to the cited page. */
export function StudyStudio() {
  const ws = useWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  const docs = useEntities("documents");
  const ready = (docs.data ?? []).filter((d) => d.status === "ready").sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const docId = params.get("doc") ?? ready[0]?.id ?? null;
  const doc = ready.find((d) => d.id === docId) ?? null;
  const file = useDocumentUrl(doc?.file_path ?? null);
  const [jump, setJump] = React.useState<{ page: number; at: number } | null>(null);
  const course = ws.courses.find((c) => c.id === doc?.course_id) ?? null;

  const onCite = (c: AiCitation) => {
    if (c.source_kind === "document" && c.source_id === doc?.id && c.page) setJump({ page: c.page, at: Date.now() });
    else router.push(c.source_kind === "note" ? `/notes/${c.source_id}` : `/library/${c.source_id}`);
  };

  return (
    <div className="grid gap-5">
      <PageHeader
        title="Study Studio"
        description="Read a document and ask about it side by side. Answers cite the passages they use; click a citation to jump to its page."
        actions={
          ready.length ? (
            <Select value={doc?.id ?? ""} onValueChange={(v) => router.replace(`/study-studio?doc=${v}`)}>
              <SelectTrigger className="w-72" aria-label="Document">
                <SelectValue placeholder="Choose a document" />
              </SelectTrigger>
              <SelectContent>
                {ready.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null
        }
      />
      {docs.isPending ? (
        <Skeleton className="h-96" />
      ) : !doc ? (
        <EmptyState
          icon={Library}
          title="No documents yet"
          description="Upload a PDF or text file to your Library, then open it here."
          action={
            <Button asChild>
              <Link href="/library">Go to Library</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <section aria-label="Document" className="min-w-0">
            {file.loading ? (
              <Skeleton className="h-[70vh]" />
            ) : !file.url ? (
              <EmptyState icon={FileText} title="The file can't be opened" description={file.error ?? undefined} />
            ) : viewerFor(doc.mime_type) === "pdf" ? (
              <PdfViewer url={file.url} title={doc.title} jump={jump} />
            ) : viewerFor(doc.mime_type) === "text" ? (
              <TextViewer doc={doc} url={file.url} />
            ) : (
              <EmptyState icon={FileText} title="Preview isn't available for this file type" description="The assistant can still use its extracted text, if any." />
            )}
            {!doc.extracted_text ? <p className="mt-2 text-[12px] text-warning">This document has no searchable text (scanned or image-only), so the assistant can&apos;t cite it.</p> : null}
          </section>
          <TutorChat scope={{ documentId: doc.id }} baseMode="studio" course={course ? { name: course.name, code: course.code } : null} onCite={onCite} className="lg:grid-cols-1 xl:grid-cols-1" />
        </div>
      )}
    </div>
  );
}
