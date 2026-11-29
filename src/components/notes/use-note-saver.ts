"use client";

import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage } from "@/lib/data/hooks";
import type { Repository } from "@/lib/data/repository";
import { diffLinks, resolveNoteLinks, shouldSnapshot, versionsToPrune } from "@/lib/domain/notes";
import type { Note, RichNode } from "@/lib/domain/types";

export type SaveStatus = "idle" | "pending" | "saving" | "saved" | "error";

export interface NoteDraft {
  title: string;
  content: RichNode;
  content_text: string;
}

/**
 * Persists a note's title, content, outgoing [[links]] and (at most every ten
 * minutes) a version snapshot. Shared by autosave and explicit actions.
 */
export async function persistNote(
  repo: Repository,
  note: Note,
  draft: NoteDraft,
  opts: { now: Date; reason?: "autosave" | "manual" | "restore" },
) {
  const saved = await repo.update("notes", note.id, {
    title: draft.title.trim() || "Untitled",
    content: draft.content,
    content_text: draft.content_text,
  });

  // Outgoing links.
  const [notes, links] = await Promise.all([repo.list("notes"), repo.list("note_links")]);
  const { targetIds } = resolveNoteLinks(saved, notes);
  const mine = links.filter((l) => l.source_note_id === note.id);
  const { add, remove } = diffLinks(
    mine.map((l) => l.target_note_id),
    targetIds,
  );
  for (const id of remove) {
    const row = mine.find((l) => l.target_note_id === id);
    if (row) await repo.remove("note_links", row.id);
  }
  if (add.length)
    await repo.createMany(
      "note_links",
      add.map((target_note_id) => ({ source_note_id: note.id, target_note_id })),
    );

  // Version history.
  const versions = (await repo.list("note_versions"))
    .filter((v) => v.note_id === note.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const last = versions[0] ?? null;
  const reason = opts.reason ?? "autosave";
  const snapshot =
    reason !== "autosave"
      ? last?.content_text !== saved.content_text || last?.title !== saved.title || reason === "restore"
      : shouldSnapshot({
          lastSnapshotAt: last?.created_at ?? null,
          now: opts.now,
          lastSnapshotText: last ? `${last.title}\n${last.content_text}` : null,
          text: `${saved.title}\n${saved.content_text}`,
        });
  if (snapshot && saved.content_text.trim()) {
    await repo.create("note_versions", {
      note_id: note.id,
      title: saved.title,
      content: saved.content,
      content_text: saved.content_text,
      reason,
    });
    for (const id of versionsToPrune([...versions, { id: "new", reason, created_at: opts.now.toISOString() }]))
      if (id !== "new") await repo.remove("note_versions", id);
  }
  return saved;
}

/** Debounced autosave for the open note. Flushes on unmount and before the page unloads. */
export function useNoteSaver(note: Note | undefined, delay = 800) {
  const repo = useRepository();
  const qc = useQueryClient();
  const [status, setStatus] = React.useState<SaveStatus>("idle");
  const [error, setError] = React.useState<string | null>(null);
  const pending = React.useRef<NoteDraft | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = React.useRef<Promise<void> | null>(null);
  const noteRef = React.useRef(note);
  React.useEffect(() => {
    noteRef.current = note;
  }, [note]);

  const flush = React.useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const n = noteRef.current;
    const draft = pending.current;
    if (!n || !draft) return;
    pending.current = null;
    await running.current;
    setStatus("saving");
    running.current = persistNote(repo, n, draft, { now: new Date() })
      .then(async () => {
        setError(null);
        setStatus(pending.current ? "pending" : "saved");
        await Promise.all([
          qc.invalidateQueries({ queryKey: entityKey("notes") }),
          qc.invalidateQueries({ queryKey: entityKey("note_links") }),
          qc.invalidateQueries({ queryKey: entityKey("note_versions") }),
        ]);
      })
      .catch((e: unknown) => {
        // Keep the draft so the next edit (or retry) saves it.
        pending.current ??= draft;
        setError(errorMessage(e));
        setStatus("error");
      });
    await running.current;
  }, [qc, repo]);

  const schedule = React.useCallback(
    (draft: NoteDraft) => {
      pending.current = draft;
      setStatus("pending");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), delay);
    },
    [delay, flush],
  );

  React.useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (pending.current) {
        void flush();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      void flush();
    };
  }, [flush]);

  return { schedule, flush, status, error };
}
