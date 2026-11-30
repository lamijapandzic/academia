"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage } from "@/lib/data/hooks";
import { documentMimeType, guessDocumentKind, normaliseExtractedText, titleFromFileName } from "@/lib/domain/documents";
import { MAX_DOCUMENT_BYTES } from "@/lib/domain/schemas";
import type { LibraryDocument } from "@/lib/domain/types";
import { extractPdfText } from "@/lib/documents/pdf";

export interface UploadProgress {
  name: string;
  state: "queued" | "uploading" | "processing" | "done" | "failed";
  error?: string;
}

/**
 * Upload pipeline: create the row → store the file → extract text in the
 * browser (PDF text layer or plain text) → mark ready. Every step updates the
 * row's status, so a failure is visible and the file can be removed or retried.
 */
export function useUploadDocuments() {
  const repo = useRepository();
  const qc = useQueryClient();
  const [progress, setProgress] = React.useState<UploadProgress[]>([]);
  const refresh = () => qc.invalidateQueries({ queryKey: entityKey("documents") });

  const upload = async (files: File[], opts: { course_id?: string | null } = {}) => {
    const queue = files.map((f) => ({ name: f.name, state: "queued" as const }));
    setProgress(queue);
    const set = (i: number, p: Partial<UploadProgress>) => setProgress((all) => all.map((x, j) => (j === i ? { ...x, ...p } : x)));
    const created: LibraryDocument[] = [];
    for (const [i, file] of files.entries()) {
      const mime = documentMimeType(file.name, file.type);
      if (!mime) {
        set(i, { state: "failed", error: "Unsupported file type. Use PDF, images, text, Markdown, Word or PowerPoint." });
        continue;
      }
      if (file.size > MAX_DOCUMENT_BYTES) {
        set(i, { state: "failed", error: "Larger than 100 MB." });
        continue;
      }
      let row: LibraryDocument | null = null;
      try {
        set(i, { state: "uploading" });
        row = await repo.create("documents", {
          title: titleFromFileName(file.name),
          file_name: file.name.slice(0, 255),
          mime_type: mime,
          size_bytes: file.size,
          kind: guessDocumentKind(file.name),
          course_id: opts.course_id ?? null,
          status: "uploading",
        });
        await refresh();
        const path = await repo.uploadDocumentFile(row.id, file, file.name);
        await repo.update("documents", row.id, { file_path: path, status: "processing" });
        await refresh();
        set(i, { state: "processing" });

        let text: string | null = null;
        let pages: number | null = null;
        if (mime === "application/pdf") {
          try {
            const out = await extractPdfText(await file.arrayBuffer());
            text = out.text;
            pages = out.pages;
          } catch {
            // The file is stored and viewable even when text can't be extracted (encrypted or damaged PDFs).
            text = null;
          }
        } else if (mime === "text/plain" || mime === "text/markdown") {
          text = await file.text();
        }
        const final = await repo.update("documents", row.id, {
          status: "ready",
          page_count: pages,
          extracted_text: text ? normaliseExtractedText(text) : null,
          error:
            mime === "application/pdf" && !text?.trim()
              ? "No text layer found (scanned PDF?) — the file can be viewed but not searched."
              : null,
        });
        created.push(final);
        set(i, { state: "done" });
      } catch (e) {
        const message = errorMessage(e);
        set(i, { state: "failed", error: message });
        if (row) await repo.update("documents", row.id, { status: "failed", error: message.slice(0, 500) }).catch(() => undefined);
      }
      await refresh();
    }
    const failed = files.length - created.length;
    if (created.length) toast.success(`${created.length} document${created.length === 1 ? "" : "s"} added`);
    if (failed) toast.error(`${failed} file${failed === 1 ? "" : "s"} could not be added`);
    return created;
  };

  return { upload, progress, clearProgress: () => setProgress([]) };
}

/** Deletes the stored file and then the row (notes keep their text; their link is cleared). */
export function useDeleteDocument() {
  const repo = useRepository();
  const qc = useQueryClient();
  return async (doc: LibraryDocument) => {
    try {
      if (doc.file_path) await repo.deleteDocumentFile(doc.file_path).catch(() => undefined);
      await repo.remove("documents", doc.id);
      await qc.invalidateQueries({ queryKey: ["entity"] });
      toast.success("Document deleted");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
}

/** Resolves a viewable URL for a stored file, revoking blob: URLs on unmount. */
export function useDocumentUrl(path: string | null) {
  const repo = useRepository();
  const [state, setState] = React.useState<{ path: string | null; url: string | null; error: string | null }>({
    path: null,
    url: null,
    error: null,
  });
  React.useEffect(() => {
    if (!path) return;
    let cancelled = false;
    let created: string | null = null;
    repo
      .documentFileUrl(path)
      .then((url) => {
        created = url;
        if (!cancelled) setState({ path, url, error: null });
      })
      .catch((e: unknown) => !cancelled && setState({ path, url: null, error: errorMessage(e) }));
    return () => {
      cancelled = true;
      if (created?.startsWith("blob:")) URL.revokeObjectURL(created);
    };
  }, [path, repo]);
  const current = state.path === path;
  return { url: current ? state.url : null, error: current ? state.error : null, loading: Boolean(path) && !current };
}
