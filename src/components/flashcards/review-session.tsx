"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, Layers, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Kbd } from "@/components/ui/kbd";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { RichAnswer } from "@/components/ai/rich-answer";
import { useRepository } from "@/lib/data/provider";
import { errorMessage, useEntities } from "@/lib/data/hooks";
import { cardSides } from "@/lib/domain/flashcards";
import { formatInterval, previewIntervals, review, type CardMemory } from "@/lib/domain/fsrs";
import type { Flashcard, Rating } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { deckCounts } from "./flashcards-view";

/** Wall-clock milliseconds; only called from event handlers. */
const clockMs = () => Date.now();

const RATINGS: { rating: Rating; label: string; key: string; className: string }[] = [
  { rating: 1, label: "Again", key: "1", className: "border-danger/40 text-danger hover:bg-danger/10" },
  { rating: 2, label: "Hard", key: "2", className: "border-warning/40 text-warning hover:bg-warning/10" },
  { rating: 3, label: "Good", key: "3", className: "border-success/40 text-success hover:bg-success/10" },
  { rating: 4, label: "Easy", key: "4", className: "border-info/40 text-info hover:bg-info/10" },
];

/**
 * Review session over one deck (?deck=) or all decks. Space shows the answer,
 * 1–4 rate it. Each rating updates the card's FSRS state and writes a review
 * log entry; Undo restores the previous state.
 */
export function ReviewSession() {
  const params = useSearchParams();
  const deckId = params.get("deck");
  const repo = useRepository();
  const qc = useQueryClient();
  const decks = useEntities("flashcard_decks");
  const cards = useEntities("flashcards");
  const reviews = useEntities("flashcard_reviews");
  const [queue, setQueue] = React.useState<Flashcard[] | null>(null);
  const [shown, setShown] = React.useState(false);
  const [done, setDone] = React.useState(0);
  const [startedAt, setStartedAt] = React.useState(() => Date.now());
  const [undo, setUndo] = React.useState<{ card: Flashcard; reviewId: string; queue: Flashcard[] } | null>(null);
  const [busy, setBusy] = React.useState(false);

  const deckList = React.useMemo(() => (decks.data ?? []).filter((d) => !deckId || d.id === deckId), [decks.data, deckId]);
  // Build the queue once per session (when data has loaded).
  React.useEffect(() => {
    if (queue || !decks.data || !cards.data || !reviews.data) return;
    const now = new Date();
    const q = deckList.flatMap((d) => deckCounts(d, cards.data!, reviews.data!, now).queue);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time initialisation from fetched data
    setQueue(q);
  }, [queue, decks.data, cards.data, reviews.data, deckList]);

  const current = queue?.[0] ?? null;
  const deck = current ? decks.data?.find((d) => d.id === current.deck_id) : null;
  const opts = deck ? { desiredRetention: deck.desired_retention } : {};
  const previews = current ? previewIntervals(current, new Date(), opts) : null;

  const rate = async (rating: Rating) => {
    if (!current || busy) return;
    setBusy(true);
    try {
      const now = new Date();
      const result = review(current, rating, now, opts);
      const updated = await repo.update("flashcards", current.id, { ...result.card });
      const log = await repo.create("flashcard_reviews", {
        card_id: current.id,
        rating,
        state_before: result.stateBefore,
        elapsed_days: result.elapsedDays,
        scheduled_days: result.scheduledDays,
        stability: result.card.stability,
        difficulty: result.card.difficulty,
        duration_ms: Math.min(3600000, clockMs() - startedAt),
        reviewed_at: now.toISOString(),
      });
      const rest = queue!.slice(1);
      // Cards due again within the session (learning steps) go back into the queue in due order.
      const again = result.intervalMs <= 20 * 60_000 ? [{ ...current, ...updated }] : [];
      const next = [...rest, ...again].sort(
        (a, b) => (a.state === "new" ? 1 : 0) - (b.state === "new" ? 1 : 0) || new Date(a.due).getTime() - new Date(b.due).getTime(),
      );
      setUndo({ card: current, reviewId: log.id, queue: queue! });
      setQueue(next);
      setShown(false);
      setDone((d) => d + 1);
      setStartedAt(clockMs());
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  // The key handler is attached once and calls the latest `rate` through this ref.
  const rateRef = React.useRef<((r: Rating) => Promise<void>) | null>(null);
  React.useEffect(() => {
    rateRef.current = rate;
  });

  const undoLast = async () => {
    if (!undo) return;
    const { id: _id, user_id: _u, created_at: _c, updated_at: _up, deck_id: _d, ...memory } = undo.card;
    void _id;
    void _u;
    void _c;
    void _up;
    void _d;
    try {
      await repo.update("flashcards", undo.card.id, memory satisfies Partial<CardMemory>);
      await repo.remove("flashcard_reviews", undo.reviewId);
      setQueue(undo.queue);
      setDone((d) => Math.max(0, d - 1));
      setShown(false);
      setUndo(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /input|textarea|select/i.test(e.target.tagName)) return;
      if (!shown && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setShown(true);
      } else if (shown && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void rateRef.current?.(Number(e.key) as Rating);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown]);

  // Refresh lists when leaving so deck counts are current.
  React.useEffect(() => () => void qc.invalidateQueries({ queryKey: ["entity"] }), [qc]);

  const back = deckId ? `/flashcards/${deckId}` : "/flashcards";
  if (!queue) return <Skeleton className="h-96" />;

  return (
    <div className="mx-auto grid w-full max-w-2xl gap-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={back}>
            <ArrowLeft /> {deckId ? (deckList[0]?.name ?? "Deck") : "Flashcards"}
          </Link>
        </Button>
        <div className="text-muted-foreground ml-auto flex items-center gap-3 text-[12.5px]">
          <span className="tabular">
            {done} reviewed · {queue.length} left
          </span>
          {undo ? (
            <Button variant="ghost" size="sm" onClick={() => void undoLast()}>
              <Undo2 /> Undo
            </Button>
          ) : null}
        </div>
      </div>
      <Progress value={done + queue.length ? (done / (done + queue.length)) * 100 : 100} aria-label="Session progress" />

      {!current ? (
        <EmptyState
          icon={done ? CheckCircle2 : Layers}
          title={done ? "Done for now" : "Nothing to review"}
          description={
            done
              ? `You reviewed ${done} card${done === 1 ? "" : "s"}. Cards come back when they're due.`
              : "No cards are due and today's new cards are done."
          }
          action={
            <Button asChild variant="secondary">
              <Link href={back}>Back to {deckId ? "the deck" : "decks"}</Link>
            </Button>
          }
        />
      ) : (
        <ReviewCard card={current} shown={shown} />
      )}

      {current ? (
        !shown ? (
          <Button size="lg" onClick={() => setShown(true)} className="justify-self-center">
            Show answer <Kbd>Space</Kbd>
          </Button>
        ) : (
          <div className="grid grid-cols-4 gap-2" role="group" aria-label="How well did you remember?">
            {RATINGS.map((r) => (
              <button
                key={r.rating}
                type="button"
                disabled={busy}
                onClick={() => void rate(r.rating)}
                className={cn(
                  "bg-surface grid gap-0.5 rounded-lg border px-2 py-2.5 text-center transition-colors disabled:opacity-60",
                  r.className,
                )}
              >
                <span className="text-[14px] font-medium">{r.label}</span>
                <span className="tabular font-mono text-[11.5px] opacity-80">{previews ? formatInterval(previews[r.rating]) : ""}</span>
                <span className="sr-only">(key {r.key})</span>
              </button>
            ))}
          </div>
        )
      ) : null}
      {current ? (
        <p className="text-subtle-foreground text-center text-[11.5px]">Space to reveal · 1 Again · 2 Hard · 3 Good · 4 Easy</p>
      ) : null}
    </div>
  );
}

function ReviewCard({ card, shown }: { card: Flashcard; shown: boolean }) {
  const s = cardSides(card);
  return (
    <article
      className="border-border bg-surface grid min-h-[260px] content-center gap-5 rounded-xl border p-6 text-center shadow-xs"
      aria-live="polite"
    >
      <div className="text-[18px] leading-relaxed">
        <RichAnswer text={s.question} citations={[]} />
      </div>
      {shown ? (
        <>
          <hr className="border-border" />
          <div className="text-foreground text-[17px] leading-relaxed">
            <RichAnswer text={card.kind === "cloze" ? s.answer : s.answer || "(no answer)"} citations={[]} />
          </div>
          {s.extra ? <p className="text-muted-foreground text-[13px] whitespace-pre-wrap">{s.extra}</p> : null}
        </>
      ) : null}
    </article>
  );
}
