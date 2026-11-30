import { describe, expect, it } from "vitest";
import { buildQueue, DEFAULT_WEIGHTS, formatInterval, newCardMemory, nextIntervalDays, previewIntervals, retrievability, review, type CardMemory } from "./fsrs";
import type { Rating } from "./types";

const t0 = new Date("2026-12-01T09:00:00Z");
const at = (days: number) => new Date(t0.getTime() + days * 86_400_000);
const MIN = 60_000;
const DAY = 86_400_000;

describe("FSRS memory model", () => {
  it("retrievability is 90% after exactly S days and decreases over time", () => {
    expect(retrievability(0, 5)).toBe(1);
    expect(retrievability(5, 5)).toBeCloseTo(0.9, 6);
    expect(retrievability(20, 5)).toBeLessThan(retrievability(10, 5));
  });

  it("the interval for 90% retention equals the stability; higher retention means shorter intervals", () => {
    expect(nextIntervalDays(10, 0.9)).toBe(10);
    expect(nextIntervalDays(10, 0.95)).toBeLessThan(10);
    expect(nextIntervalDays(10, 0.8)).toBeGreaterThan(10);
    expect(nextIntervalDays(0.01, 0.9)).toBe(1);
  });
});

describe("scheduling a new card", () => {
  const card = newCardMemory(t0);
  it("uses learning steps for Again/Hard/Good and graduates on Easy", () => {
    const p = previewIntervals(card, t0);
    expect(p[1]).toBe(1 * MIN);
    expect(p[2]).toBe(5.5 * MIN);
    expect(p[3]).toBe(10 * MIN);
    expect(p[4]).toBe(Math.round(DEFAULT_WEIGHTS[3]) * DAY);
  });

  it("sets initial stability and difficulty from the first rating", () => {
    const r = review(card, 3, t0);
    expect(r.card.stability).toBeCloseTo(DEFAULT_WEIGHTS[2], 5);
    expect(r.card.state).toBe("learning");
    expect(r.card.step).toBe(1);
    expect(review(card, 1, t0).card.difficulty).toBeGreaterThan(review(card, 4, t0).card.difficulty);
  });

  it("graduates to review after the last learning step", () => {
    const a = review(card, 3, t0).card;
    const b = review(a, 3, new Date(t0.getTime() + 10 * MIN));
    expect(b.card.state).toBe("review");
    expect(b.intervalMs).toBeGreaterThanOrEqual(DAY);
  });
});

describe("reviewing a mature card", () => {
  const mature: CardMemory = { state: "review", due: at(10).toISOString(), stability: 10, difficulty: 5, reps: 4, lapses: 0, step: 0, last_review: t0.toISOString() };

  it("orders intervals Hard < Good < Easy and grows stability on success", () => {
    const now = at(10);
    const p = previewIntervals(mature, now);
    expect(p[2]).toBeLessThan(p[3]);
    expect(p[3]).toBeLessThan(p[4]);
    expect(review(mature, 3, now).card.stability).toBeGreaterThan(10);
  });

  it("a lapse reduces stability, counts the lapse and enters relearning", () => {
    const r = review(mature, 1, at(10));
    expect(r.card.state).toBe("relearning");
    expect(r.card.lapses).toBe(1);
    expect(r.card.stability).toBeLessThan(10);
    expect(r.intervalMs).toBe(10 * MIN);
  });

  it("reviewing later (lower retrievability) gives a bigger stability gain", () => {
    expect(review(mature, 3, at(30)).card.stability).toBeGreaterThan(review(mature, 3, at(5)).card.stability);
  });

  it("difficulty stays within 1–10 under repeated ratings", () => {
    let c: CardMemory = newCardMemory(t0);
    let now = t0;
    for (const g of [1, 1, 1, 1, 1, 1, 4, 4, 4, 4, 4, 4] as Rating[]) {
      now = new Date(c.due);
      c = review(c, g, now).card;
      expect(c.difficulty).toBeGreaterThanOrEqual(1);
      expect(c.difficulty).toBeLessThanOrEqual(10);
    }
  });

  it("is deterministic", () => {
    expect(review(mature, 3, at(10))).toEqual(review(mature, 3, at(10)));
  });
});

describe("queue", () => {
  const mk = (id: string, state: CardMemory["state"], dueDays: number, created = "2026-11-01") => ({ ...newCardMemory(t0), id, state, due: at(dueDays).toISOString(), suspended: false, created_at: created });
  it("orders learning, due reviews, then limited new cards; skips suspended and future", () => {
    const q = buildQueue(
      [mk("n1", "new", 0, "2026-11-01"), mk("n2", "new", 0, "2026-11-02"), mk("r1", "review", -1), mk("r2", "review", 3), mk("l1", "learning", 0), { ...mk("s", "review", -2), suspended: true }],
      t0,
      { newLimit: 2, newIntroducedToday: 1 },
    );
    expect(q.map((c) => c.id)).toEqual(["l1", "r1", "n1"]);
  });
  it("formats intervals", () => {
    expect([formatInterval(MIN), formatInterval(90 * MIN), formatInterval(3 * DAY), formatInterval(60 * DAY), formatInterval(800 * DAY)]).toEqual(["1 min", "2 h", "3 d", "2 mo", "2.2 y"]);
  });
});
