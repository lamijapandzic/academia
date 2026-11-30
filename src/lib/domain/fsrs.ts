import type { CardState, Flashcard, Rating } from "./types";

/**
 * FSRS-5 spaced-repetition scheduler (Free Spaced Repetition Scheduler,
 * open-spaced-repetition). Pure and deterministic — no interval fuzz — so
 * the same review history always gives the same schedule.
 *
 * Memory model: each card has stability S (days until recall probability
 * falls to 90%) and difficulty D (1–10). Retrievability after t days is
 * R = (1 + F·t/S)^DECAY. Intervals are chosen so R at the next review equals
 * the deck's desired retention.
 */

export const DEFAULT_WEIGHTS = [
  0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
] as const;

const DECAY = -0.5;
const FACTOR = 19 / 81;
const DAY_MS = 86_400_000;
const MIN_MS = 60_000;
export const MAX_INTERVAL_DAYS = 36_500;

export interface SchedulerOptions {
  desiredRetention?: number;
  /** Learning steps for new cards, in minutes. */
  learningSteps?: number[];
  /** Relearning steps after a lapse, in minutes. */
  relearningSteps?: number[];
  weights?: readonly number[];
}

export type CardMemory = Pick<Flashcard, "state" | "due" | "stability" | "difficulty" | "reps" | "lapses" | "step" | "last_review">;

export interface ReviewResult {
  card: CardMemory;
  /** Time until the card is due again. */
  intervalMs: number;
  /** For the review log. */
  elapsedDays: number;
  scheduledDays: number;
  stateBefore: CardState;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function retrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  return Math.pow(1 + (FACTOR * Math.max(0, elapsedDays)) / stability, DECAY);
}

/** Interval in whole days that brings retrievability down to `retention`. */
export function nextIntervalDays(stability: number, retention: number): number {
  const raw = (stability / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);
  return clamp(Math.round(raw), 1, MAX_INTERVAL_DAYS);
}

function initStability(g: Rating, w: readonly number[]) {
  return Math.max(w[g - 1]!, 0.1);
}
function initDifficulty(g: Rating, w: readonly number[]) {
  return clamp(w[4]! - Math.exp(w[5]! * (g - 1)) + 1, 1, 10);
}
function nextDifficulty(d: number, g: Rating, w: readonly number[]) {
  const delta = -w[6]! * (g - 3);
  const damped = d + (delta * (10 - d)) / 9;
  return clamp(w[7]! * initDifficulty(4, w) + (1 - w[7]!) * damped, 1, 10);
}
function recallStability(d: number, s: number, r: number, g: Rating, w: readonly number[]) {
  const hard = g === 2 ? w[15]! : 1;
  const easy = g === 4 ? w[16]! : 1;
  return s * (1 + Math.exp(w[8]!) * (11 - d) * Math.pow(s, -w[9]!) * (Math.exp(w[10]! * (1 - r)) - 1) * hard * easy);
}
function forgetStability(d: number, s: number, r: number, w: readonly number[]) {
  return Math.min(w[11]! * Math.pow(d, -w[12]!) * (Math.pow(s + 1, w[13]!) - 1) * Math.exp(w[14]! * (1 - r)), s);
}
function shortTermStability(s: number, g: Rating, w: readonly number[]) {
  return s * Math.exp(w[17]! * (g - 3 + w[18]!));
}

export function newCardMemory(now: Date): CardMemory {
  return { state: "new", due: now.toISOString(), stability: 0, difficulty: 0, reps: 0, lapses: 0, step: 0, last_review: null };
}

/** Applies one rating (1 Again, 2 Hard, 3 Good, 4 Easy) at time `now`. */
export function review(card: CardMemory, g: Rating, now: Date, opts: SchedulerOptions = {}): ReviewResult {
  const w = opts.weights ?? DEFAULT_WEIGHTS;
  const retention = opts.desiredRetention ?? 0.9;
  const learning = opts.learningSteps ?? [1, 10];
  const relearning = opts.relearningSteps ?? [10];
  const elapsedDays = card.last_review ? Math.max(0, (now.getTime() - new Date(card.last_review).getTime()) / DAY_MS) : 0;
  const stateBefore = card.state;

  let s = card.stability;
  let d = card.difficulty;
  if (card.state === "new") {
    s = initStability(g, w);
    d = initDifficulty(g, w);
  } else if (elapsedDays < 1) {
    // Reviewed again the same day (learning steps): short-term stability update.
    s = shortTermStability(s, g, w);
    d = nextDifficulty(d, g, w);
  } else {
    const r = retrievability(elapsedDays, s);
    s = g === 1 ? forgetStability(d, s, r, w) : recallStability(d, s, r, g, w);
    d = nextDifficulty(d, g, w);
  }
  s = clamp(s, 0.01, MAX_INTERVAL_DAYS * 10);

  const toReview = (ratingForInterval: Rating): Pick<ReviewResult, "intervalMs"> & { state: CardState; step: number } => {
    let days = nextIntervalDays(s, retention);
    if (ratingForInterval === 4) days = Math.max(days, 2);
    return { intervalMs: days * DAY_MS, state: "review", step: 0 };
  };

  let next: { intervalMs: number; state: CardState; step: number };
  let lapses = card.lapses;
  if (card.state === "review") {
    if (g === 1) {
      lapses += 1;
      next = relearning.length ? { intervalMs: relearning[0]! * MIN_MS, state: "relearning", step: 0 } : toReview(1);
    } else {
      // Keep Hard ≤ Good ≤ Easy for the same card.
      const intervalFor = (gr: Rating) => nextIntervalDays(clamp(recallStability(card.difficulty, card.stability, retrievability(elapsedDays, card.stability), gr, w), 0.01, 1e6), retention);
      const hardI = intervalFor(2);
      const goodI = Math.max(intervalFor(3), hardI + 1);
      const easyI = Math.max(intervalFor(4), goodI + 1);
      const days = g === 2 ? Math.min(hardI, goodI) : g === 3 ? goodI : easyI;
      next = { intervalMs: clamp(days, 1, MAX_INTERVAL_DAYS) * DAY_MS, state: "review", step: 0 };
    }
  } else {
    // new / learning / relearning: walk the steps.
    const steps = card.state === "relearning" ? relearning : learning;
    const step = card.state === "new" ? 0 : card.step;
    if (g === 1) next = steps.length ? { intervalMs: steps[0]! * MIN_MS, state: card.state === "relearning" ? "relearning" : "learning", step: 0 } : toReview(1);
    else if (g === 2) {
      const cur = steps[step] ?? steps[steps.length - 1] ?? 10;
      const hardMin = step === 0 && steps.length > 1 ? (steps[0]! + steps[1]!) / 2 : cur;
      next = steps.length ? { intervalMs: hardMin * MIN_MS, state: card.state === "relearning" ? "relearning" : "learning", step } : toReview(2);
    } else if (g === 3) {
      const nextStep = card.state === "new" ? 1 : step + 1;
      next = nextStep < steps.length ? { intervalMs: steps[nextStep]! * MIN_MS, state: card.state === "relearning" ? "relearning" : "learning", step: nextStep } : toReview(3);
    } else next = toReview(4);
  }

  return {
    card: {
      state: next.state,
      due: new Date(now.getTime() + next.intervalMs).toISOString(),
      stability: s,
      difficulty: d,
      reps: card.reps + 1,
      lapses,
      step: next.step,
      last_review: now.toISOString(),
    },
    intervalMs: next.intervalMs,
    elapsedDays,
    scheduledDays: next.intervalMs / DAY_MS,
    stateBefore,
  };
}

/** What each button would do — shown on the rating buttons. */
export function previewIntervals(card: CardMemory, now: Date, opts: SchedulerOptions = {}): Record<Rating, number> {
  return { 1: review(card, 1, now, opts).intervalMs, 2: review(card, 2, now, opts).intervalMs, 3: review(card, 3, now, opts).intervalMs, 4: review(card, 4, now, opts).intervalMs };
}

export function formatInterval(ms: number): string {
  const min = ms / MIN_MS;
  if (min < 60) return `${Math.max(1, Math.round(min))} min`;
  const h = min / 60;
  if (h < 24) return `${Math.round(h)} h`;
  const d = ms / DAY_MS;
  if (d < 30) return `${Math.round(d)} d`;
  if (d < 365) return `${Math.round(d / 30)} mo`;
  return `${(d / 365).toFixed(1)} y`;
}

/**
 * Today's queue: due learning/relearning first (by due time), then due
 * reviews, then up to `newLimit` new cards (minus those already introduced today).
 */
export function buildQueue<T extends CardMemory & { id: string; suspended: boolean; created_at: string }>(cards: T[], now: Date, opts: { newLimit: number; newIntroducedToday: number }): T[] {
  const active = cards.filter((c) => !c.suspended);
  const dueTime = (c: T) => new Date(c.due).getTime();
  const learning = active.filter((c) => (c.state === "learning" || c.state === "relearning") && dueTime(c) <= now.getTime() + 20 * MIN_MS).sort((a, b) => dueTime(a) - dueTime(b));
  const reviews = active.filter((c) => c.state === "review" && dueTime(c) <= now.getTime()).sort((a, b) => dueTime(a) - dueTime(b));
  const fresh = active
    .filter((c) => c.state === "new")
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, Math.max(0, opts.newLimit - opts.newIntroducedToday));
  return [...learning, ...reviews, ...fresh];
}
