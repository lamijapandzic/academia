"use client";

import * as React from "react";
import Link from "next/link";
import { Layers, MoreHorizontal, Pencil, Play, Plus, Trash2 } from "lucide-react";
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
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { CourseDot } from "@/components/academic/course-dot";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import { buildQueue } from "@/lib/domain/fsrs";
import type { Flashcard, FlashcardDeck, FlashcardReview } from "@/lib/domain/types";
import { useWorkspace } from "@/lib/workspace/use-workspace";

/** Cards due now in a deck, and how many new cards were introduced today (local day). */
export function deckCounts(deck: FlashcardDeck, cards: Flashcard[], reviews: FlashcardReview[], now: Date) {
  const mine = cards.filter((c) => c.deck_id === deck.id);
  const ids = new Set(mine.map((c) => c.id));
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const newToday = reviews.filter((r) => ids.has(r.card_id) && r.state_before === "new" && new Date(r.reviewed_at) >= startOfDay).length;
  const queue = buildQueue(mine, now, { newLimit: deck.new_per_day, newIntroducedToday: newToday });
  return {
    total: mine.length,
    due: queue.filter((c) => c.state !== "new").length,
    fresh: queue.filter((c) => c.state === "new").length,
    queue,
    newToday,
  };
}

export function FlashcardsView({ courseId, embedded }: { courseId?: string; embedded?: boolean }) {
  const ws = useWorkspace();
  const decks = useEntities("flashcard_decks");
  const cards = useEntities("flashcards");
  const reviews = useEntities("flashcard_reviews");
  const m = useEntityMutations("flashcard_decks", { removed: "Deck deleted" });
  const [editing, setEditing] = React.useState<FlashcardDeck | "new" | null>(null);
  const [deleting, setDeleting] = React.useState<FlashcardDeck | null>(null);
  const now = new Date();
  const list = (decks.data ?? []).filter((d) => !courseId || d.course_id === courseId).sort((a, b) => a.name.localeCompare(b.name));
  const totals = list
    .map((d) => deckCounts(d, cards.data ?? [], reviews.data ?? [], now))
    .reduce((s, c) => ({ due: s.due + c.due, fresh: s.fresh + c.fresh }), { due: 0, fresh: 0 });

  return (
    <div className="grid gap-6">
      {embedded ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-muted-foreground text-[13px]">Spaced-repetition decks for this course.</p>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus /> New deck
          </Button>
        </div>
      ) : (
        <PageHeader
          title="Flashcards"
          description="Spaced repetition with the FSRS algorithm: each card comes back just before you'd forget it. Supports cloze deletions, reverse cards and Anki/CSV import."
          actions={
            <>
              {totals.due + totals.fresh > 0 ? (
                <Button asChild variant="secondary">
                  <Link href="/flashcards/review">
                    <Play /> Review all ({totals.due + totals.fresh})
                  </Link>
                </Button>
              ) : null}
              <Button onClick={() => setEditing("new")}>
                <Plus /> New deck
              </Button>
            </>
          }
        />
      )}
      {decks.isPending || cards.isPending ? (
        <Skeleton className="h-40" />
      ) : !list.length ? (
        <EmptyState
          icon={Layers}
          title="No decks yet"
          description="Create a deck, then add cards or import them from Anki or a CSV file."
          action={<Button onClick={() => setEditing("new")}>New deck</Button>}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Decks">
          {list.map((d) => {
            const c = deckCounts(d, cards.data ?? [], reviews.data ?? [], now);
            const course = ws.courses.find((x) => x.id === d.course_id);
            return (
              <li key={d.id} className="border-border bg-surface grid gap-3 rounded-lg border p-4">
                <div className="flex items-start gap-2">
                  <Link href={`/flashcards/${d.id}`} className="min-w-0 flex-1 text-[15px] font-medium hover:underline">
                    {d.name}
                  </Link>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${d.name}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setEditing(d)}>
                        <Pencil /> Edit deck
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-danger" onSelect={() => setDeleting(d)}>
                        <Trash2 /> Delete deck
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {course ? (
                  <p className="text-muted-foreground flex items-center gap-1.5 text-[12px]">
                    <CourseDot color={course.color} /> {course.name}
                  </p>
                ) : null}
                <p className="flex flex-wrap gap-2 text-[12.5px]">
                  <Badge variant={c.due ? "warning" : "neutral"}>{c.due} due</Badge>
                  <Badge variant={c.fresh ? "info" : "neutral"}>{c.fresh} new today</Badge>
                  <span className="text-muted-foreground tabular">{c.total} cards</span>
                </p>
                <Button asChild size="sm" variant={c.due + c.fresh ? "primary" : "secondary"} className="w-fit">
                  <Link href={c.due + c.fresh ? `/flashcards/review?deck=${d.id}` : `/flashcards/${d.id}`}>
                    {c.due + c.fresh ? "Study now" : "Open deck"}
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <DeckDialog
        deck={editing === "new" ? null : editing}
        open={editing != null}
        onClose={() => setEditing(null)}
        defaultCourseId={courseId ?? null}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        destructive
        title={`Delete “${deleting?.name ?? ""}”?`}
        description="The deck, all of its cards and their review history are deleted."
        confirmLabel="Delete deck"
        onConfirm={async () => {
          if (deleting) await m.remove.mutateAsync(deleting.id);
        }}
      />
    </div>
  );
}

export function DeckDialog({
  deck,
  open,
  onClose,
  defaultCourseId,
}: {
  deck: FlashcardDeck | null;
  open: boolean;
  onClose: () => void;
  defaultCourseId: string | null;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{deck ? "Edit deck" : "New deck"}</DialogTitle>
          <DialogDescription>
            Desired retention is the recall probability FSRS aims for when a card comes back. Higher means more reviews.
          </DialogDescription>
        </DialogHeader>
        {open ? <DeckForm key={deck?.id ?? "new"} deck={deck} onClose={onClose} defaultCourseId={defaultCourseId} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function DeckForm({ deck, onClose, defaultCourseId }: { deck: FlashcardDeck | null; onClose: () => void; defaultCourseId: string | null }) {
  const ws = useWorkspace();
  const m = useEntityMutations("flashcard_decks", { created: "Deck created", updated: "Deck saved" });
  const [name, setName] = React.useState(deck?.name ?? "");
  const [description, setDescription] = React.useState(deck?.description ?? "");
  const [course, setCourse] = React.useState(deck?.course_id ?? defaultCourseId ?? "none");
  const [retention, setRetention] = React.useState(String(deck?.desired_retention ?? 0.9));
  const [perDay, setPerDay] = React.useState(String(deck?.new_per_day ?? 20));
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const patch = {
          name,
          description: description || null,
          course_id: course === "none" ? null : course,
          desired_retention: Number(retention),
          new_per_day: Number(perDay),
        };
        if (deck) await m.update.mutateAsync({ id: deck.id, patch });
        else await m.create.mutateAsync(patch);
        onClose();
      }}
    >
      <Field id="deck-name" label="Name">
        <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
      </Field>
      <Field id="deck-course" label="Course" optional>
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="deck-retention" label="Desired retention">
          <Select value={retention} onValueChange={setRetention}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {["0.8", "0.85", "0.9", "0.93", "0.95", "0.97"].map((r) => (
                <SelectItem key={r} value={r}>
                  {Math.round(Number(r) * 100)}%{r === "0.9" ? " (recommended)" : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="deck-perday" label="New cards per day">
          <Input type="number" min={0} max={500} value={perDay} onChange={(e) => setPerDay(e.target.value)} className="tabular" />
        </Field>
      </div>
      <Field id="deck-desc" label="Description" optional>
        <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={1000} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{deck ? "Save" : "Create deck"}</Button>
      </DialogFooter>
    </form>
  );
}
