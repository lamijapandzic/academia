"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Download,
  Layers,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { GenerateDialog } from "@/components/ai/generate-dialog";
import { useRepository } from "@/lib/data/provider";
import { entityKey, errorMessage, useEntities, useEntityMutations } from "@/lib/data/hooks";
import { cardSides, cardsFor, clozeIndices, exportAnki, exportCsv, importCards } from "@/lib/domain/flashcards";
import { formatInterval, newCardMemory } from "@/lib/domain/fsrs";
import { foldText } from "@/lib/domain/notes";
import type { Flashcard, FlashcardDeck } from "@/lib/domain/types";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { deckCounts, DeckDialog } from "./flashcards-view";

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Creates the cards for one note (basic, basic + reverse, or one per cloze deletion), sharing a group id. */
export async function addNote(
  repo: ReturnType<typeof useRepository>,
  deckId: string,
  input: { front: string; back: string; reverse?: boolean; tags?: string[]; node_id?: string | null },
) {
  const drafts = cardsFor(input);
  const group = drafts.length > 1 ? crypto.randomUUID() : null;
  return repo.createMany(
    "flashcards",
    drafts.map((d) => ({
      deck_id: deckId,
      kind: d.kind,
      front: d.front,
      back: d.back,
      cloze_index: d.cloze_index,
      group_id: group,
      tags: input.tags ?? [],
      node_id: input.node_id ?? null,
    })),
  );
}

export function DeckPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const decks = useEntities("flashcard_decks");
  const deck = decks.data?.find((d) => d.id === deckId);
  if (decks.isPending) return <Skeleton className="h-96" />;
  if (!deck)
    return (
      <EmptyState
        icon={Layers}
        title="Deck not found"
        action={
          <Button asChild variant="secondary">
            <Link href="/flashcards">All decks</Link>
          </Button>
        }
      />
    );
  return <DeckWorkspace deck={deck} />;
}

function DeckWorkspace({ deck }: { deck: FlashcardDeck }) {
  const ws = useWorkspace();
  const repo = useRepository();
  const qc = useQueryClient();
  const cards = useEntities("flashcards");
  const reviews = useEntities("flashcard_reviews");
  const m = useEntityMutations("flashcards");
  const [query, setQuery] = React.useState("");
  const [editing, setEditing] = React.useState<Flashcard | "new" | null>(null);
  const [editDeck, setEditDeck] = React.useState(false);
  const [generate, setGenerate] = React.useState(false);
  const fileInput = React.useRef<HTMLInputElement>(null);
  const course = ws.courses.find((c) => c.id === deck.course_id);
  const mine = (cards.data ?? []).filter((c) => c.deck_id === deck.id);
  const [now] = React.useState(() => Date.now());
  const counts = deckCounts(deck, cards.data ?? [], reviews.data ?? [], new Date(now));
  const shown = (
    query.trim() ? mine.filter((c) => foldText(`${c.front} ${c.back} ${c.tags.join(" ")}`).includes(foldText(query.trim()))) : mine
  ).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const refresh = () => qc.invalidateQueries({ queryKey: entityKey("flashcards") });

  const onImport = async (file: File) => {
    try {
      const { cards: imported, skipped, format } = importCards(await file.text());
      if (!imported.length) {
        toast.error("No cards found. Use two columns (front, back), comma- or tab-separated, or an Anki “Notes in Plain Text” export.");
        return;
      }
      let n = 0;
      for (const c of imported) n += (await addNote(repo, deck.id, { front: c.front, back: c.back, tags: c.tags })).length;
      await refresh();
      toast.success(
        `Imported ${n} card${n === 1 ? "" : "s"} from ${format.toUpperCase()}${skipped ? ` · ${skipped} row${skipped === 1 ? "" : "s"} skipped` : ""}`,
      );
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={course ? `/courses/${course.id}?tab=flashcards` : "/flashcards"}>
            <ArrowLeft /> {course ? course.name : "Flashcards"}
          </Link>
        </Button>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{deck.name}</h1>
          <p className="text-muted-foreground mt-1 flex flex-wrap gap-2 text-[12.5px]">
            <span className="tabular">{mine.length} cards</span>· <span className="tabular">{counts.due} due</span>·{" "}
            <span className="tabular">{counts.fresh} new today</span>· retention {Math.round(deck.desired_retention * 100)}%
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild disabled={!counts.queue.length} variant={counts.queue.length ? "primary" : "secondary"}>
            <Link href={`/flashcards/review?deck=${deck.id}`} aria-disabled={!counts.queue.length}>
              <Play /> Study ({counts.queue.length})
            </Link>
          </Button>
          <Button variant="secondary" onClick={() => setEditing("new")}>
            <Plus /> Add card
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="secondary" size="icon" aria-label="More deck actions">
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setGenerate(true)}>
                <Sparkles /> Generate from notes (AI)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => fileInput.current?.click()}>
                <Upload /> Import CSV or Anki text
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => download(`${deck.name}.txt`, exportAnki(mine), "text/plain;charset=utf-8")}
                disabled={!mine.length}
              >
                <Download /> Export for Anki
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => download(`${deck.name}.csv`, exportCsv(mine), "text/csv;charset=utf-8")}
                disabled={!mine.length}
              >
                <Download /> Export CSV
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setEditDeck(true)}>
                <Pencil /> Deck settings
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <input
            ref={fileInput}
            type="file"
            accept=".csv,.txt,.tsv,text/csv,text/plain"
            className="sr-only"
            aria-label="Import cards file"
            onChange={(e) => e.target.files?.[0] && void onImport(e.target.files[0]).then(() => (e.target.value = ""))}
          />
        </div>
      </div>

      <div className="relative">
        <Search className="text-subtle-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search cards"
          aria-label="Search cards"
          className="pl-9"
        />
      </div>

      {cards.isPending ? (
        <Skeleton className="h-40" />
      ) : !shown.length ? (
        <EmptyState
          icon={Layers}
          title={query ? "No cards match" : "No cards yet"}
          description={query ? undefined : "Add a card, import from Anki or CSV, or generate cards from your notes."}
        />
      ) : (
        <ul className="divide-border border-border bg-surface divide-y rounded-lg border" aria-label="Cards">
          {shown.map((c) => {
            const s = cardSides(c);
            return (
              <li key={c.id} className="flex items-start gap-3 px-4 py-3">
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <p className="text-[13.5px] whitespace-pre-wrap">{s.question}</p>
                  <p className="text-muted-foreground text-[12.5px] whitespace-pre-wrap">{s.answer}</p>
                  <p className="text-subtle-foreground flex flex-wrap items-center gap-2 pt-1 text-[11.5px]">
                    <Badge variant="outline">
                      {c.kind === "cloze" ? `Cloze ${c.cloze_index}` : c.kind === "reverse" ? "Reverse" : "Basic"}
                    </Badge>
                    {c.suspended ? <Badge variant="warning">Suspended</Badge> : null}
                    <span>
                      {c.state === "new"
                        ? "New"
                        : c.state === "review"
                          ? `Due ${new Date(c.due).getTime() <= now ? "now" : `in ${formatInterval(new Date(c.due).getTime() - now)}`}`
                          : "Learning"}
                    </span>
                    {c.lapses ? (
                      <span>
                        {c.lapses} lapse{c.lapses === 1 ? "" : "s"}
                      </span>
                    ) : null}
                    {c.tags.map((t) => (
                      <span key={t}>#{t}</span>
                    ))}
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-xs" aria-label={`Actions for card ${s.question.slice(0, 40)}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing(c)}>
                      <Pencil /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => m.update.mutate({ id: c.id, patch: { suspended: !c.suspended } })}>
                      {c.suspended ? <Play /> : <Pause />} {c.suspended ? "Unsuspend" : "Suspend"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => m.update.mutate({ id: c.id, patch: { ...newCardMemory(new Date()) } })}>
                      <RotateCcw /> Reset progress
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-danger" onSelect={() => m.remove.mutate(c.id)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}

      <CardDialog deck={deck} card={editing === "new" ? null : editing} open={editing != null} onClose={() => setEditing(null)} />
      <DeckDialog deck={deck} open={editDeck} onClose={() => setEditDeck(false)} defaultCourseId={deck.course_id} />
      <GenerateDialog
        kind="flashcards"
        open={generate}
        onOpenChange={setGenerate}
        courseId={deck.course_id}
        onAccept={async (items) => {
          let n = 0;
          for (const it of items) n += (await addNote(repo, deck.id, { front: it.front, back: it.back, tags: ["ai-generated"] })).length;
          await refresh();
          toast.success(`${n} card${n === 1 ? "" : "s"} added`);
        }}
      />
    </div>
  );
}

function CardDialog({ deck, card, open, onClose }: { deck: FlashcardDeck; card: Flashcard | null; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{card ? "Edit card" : "Add card"}</DialogTitle>
          <DialogDescription>
            For a cloze card, wrap the hidden part like {"{{c1::answer}}"} (optionally {"{{c1::answer::hint}}"}); each number becomes its
            own card.
          </DialogDescription>
        </DialogHeader>
        {open ? <CardForm key={card?.id ?? "new"} deck={deck} card={card} onClose={onClose} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function CardForm({ deck, card, onClose }: { deck: FlashcardDeck; card: Flashcard | null; onClose: () => void }) {
  const repo = useRepository();
  const qc = useQueryClient();
  const nodes = useEntities("knowledge_nodes");
  const m = useEntityMutations("flashcards", { updated: "Card saved" });
  const [front, setFront] = React.useState(card?.front ?? "");
  const [back, setBack] = React.useState(card?.back ?? "");
  const [reverse, setReverse] = React.useState(false);
  const [tags, setTags] = React.useState((card?.tags ?? []).join(" "));
  const [node, setNode] = React.useState(card?.node_id ?? "none");
  const [another, setAnother] = React.useState(true);
  const clozes = clozeIndices(front);
  const concepts = (nodes.data ?? []).filter((n) => !deck.course_id || n.course_id === deck.course_id);

  const submit = async () => {
    const tagList = tags
      .split(/[\s,]+/)
      .filter(Boolean)
      .slice(0, 20);
    try {
      if (card) {
        await m.update.mutateAsync({ id: card.id, patch: { front, back, tags: tagList, node_id: node === "none" ? null : node } });
        // Cloze siblings share their text: keep them in sync.
        if (card.kind === "cloze" && card.group_id) {
          const siblings = (await repo.list("flashcards")).filter((c) => c.group_id === card.group_id && c.id !== card.id);
          for (const sib of siblings) await repo.update("flashcards", sib.id, { front, back, tags: tagList });
          await qc.invalidateQueries({ queryKey: entityKey("flashcards") });
        }
        onClose();
        return;
      }
      const created = await addNote(repo, deck.id, { front, back, reverse, tags: tagList, node_id: node === "none" ? null : node });
      await qc.invalidateQueries({ queryKey: entityKey("flashcards") });
      toast.success(`${created.length} card${created.length === 1 ? "" : "s"} added`);
      if (another) {
        setFront("");
        setBack("");
      } else onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Field id="card-front" label={clozes.length ? `Text (${clozes.length} cloze card${clozes.length === 1 ? "" : "s"})` : "Front"}>
        <Textarea value={front} onChange={(e) => setFront(e.target.value)} rows={3} required maxLength={4000} autoFocus />
      </Field>
      <Field id="card-back" label={clozes.length ? "Extra (shown with the answer)" : "Back"} optional={clozes.length > 0}>
        <Textarea value={back} onChange={(e) => setBack(e.target.value)} rows={3} maxLength={4000} required={!clozes.length} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="card-tags" label="Tags" optional hint="Separated by spaces">
          <Input value={tags} onChange={(e) => setTags(e.target.value)} />
        </Field>
        <Field id="card-node" label="Concept" optional hint="Counts toward mastery on the knowledge map">
          <Select value={node} onValueChange={setNode}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              {concepts.map((n) => (
                <SelectItem key={n.id} value={n.id}>
                  {n.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      {!card ? (
        <div className="flex flex-wrap gap-5">
          {!clozes.length ? (
            <div className="flex items-center gap-2">
              <Checkbox id="card-reverse" checked={reverse} onCheckedChange={(v) => setReverse(v === true)} />
              <Label htmlFor="card-reverse" className="font-normal">
                Also create the reverse card
              </Label>
            </div>
          ) : null}
          <div className="flex items-center gap-2">
            <Checkbox id="card-another" checked={another} onCheckedChange={(v) => setAnother(v === true)} />
            <Label htmlFor="card-another" className="font-normal">
              Add another after saving
            </Label>
          </div>
        </div>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          {card ? "Cancel" : "Done"}
        </Button>
        <Button type="submit">{card ? "Save" : "Add"}</Button>
      </DialogFooter>
    </form>
  );
}
