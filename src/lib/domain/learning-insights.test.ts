import { describe, expect, it } from "vitest";
import { conceptMastery, layoutLevels, mistakePatterns, readyToLearn, wouldCreateCycle, type Mastery } from "./learning-insights";
import type { Flashcard, Mistake } from "./types";

const m = (over: Partial<Mistake>): Mistake => ({
  id: Math.random().toString(36),
  user_id: "u",
  course_id: null,
  node_id: null,
  question_id: null,
  source: "manual",
  category: "calculation",
  topic: null,
  description: "x",
  correction: null,
  prevention: null,
  occurred_on: "2026-11-25",
  resolved_at: null,
  created_at: "",
  updated_at: "",
  ...over,
});

describe("mistake patterns", () => {
  it("groups by category and topic and flags recurring ones", () => {
    const mistakes = [m({ topic: "Integrals" }), m({ topic: "integrals " }), m({ topic: "Integrals", category: "careless" }), m({ node_id: "n1", occurred_on: "2026-08-01", resolved_at: "2026-08-02" })];
    const p = mistakePatterns(mistakes, [{ id: "n1", name: "Limits" }], "2026-12-01", { threshold: 3 });
    const integrals = p.find((x) => x.label === "Integrals")!;
    expect(integrals).toMatchObject({ kind: "topic", count: 3, recent: 3, recurring: true });
    expect(p.find((x) => x.key === "calculation")).toMatchObject({ count: 3, recent: 2, recurring: false, unresolved: 2 });
    expect(p.find((x) => x.label === "Limits")).toMatchObject({ count: 1, recent: 0, unresolved: 0 });
    expect(p[0]!.recurring).toBe(true);
  });
});

describe("mastery", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  const card = (over: Partial<Flashcard>): Flashcard =>
    ({ id: "c", node_id: "n1", state: "review", last_review: "2026-11-30T12:00:00Z", stability: 30, suspended: false, ...over }) as Flashcard;
  const questions = [{ id: "q1", node_id: "n1", points: 2 }];
  const att = (pts: number, at: string) => ({ question_id: "q1", outcome: "correct" as const, points_awarded: pts, at });

  it("reports no evidence honestly", () => {
    expect(conceptMastery("n1", { cards: [], questions: [], attempts: [], mistakes: [] }, now)).toMatchObject({ score: null, level: "none" });
  });
  it("combines practice and flashcard recall, and explains with the student's numbers", () => {
    const r = conceptMastery("n1", { cards: [card({})], questions, attempts: [att(2, "2026-11-30T00:00:00Z"), att(2, "2026-11-29T00:00:00Z")], mistakes: [] }, now);
    expect(r.score!).toBeGreaterThan(0.7);
    expect(r.explanation).toMatch(/2 practice answers/);
    expect(r.explanation).toMatch(/1 flashcard with 100% predicted recall/);
  });
  it("old results count less than recent ones, and open mistakes lower the score", () => {
    const recentWrong = conceptMastery("n1", { cards: [], questions, attempts: [att(2, "2025-01-01T00:00:00Z"), att(0, "2026-11-30T00:00:00Z")], mistakes: [] }, now);
    const recentRight = conceptMastery("n1", { cards: [], questions, attempts: [att(0, "2025-01-01T00:00:00Z"), att(2, "2026-11-30T00:00:00Z")], mistakes: [] }, now);
    expect(recentRight.score!).toBeGreaterThan(recentWrong.score!);
    const withMistake = conceptMastery("n1", { cards: [], questions, attempts: [att(2, "2026-11-30T00:00:00Z")], mistakes: [m({ node_id: "n1" })] }, now);
    const without = conceptMastery("n1", { cards: [], questions, attempts: [att(2, "2026-11-30T00:00:00Z")], mistakes: [] }, now);
    expect(without.score! - withMistake.score!).toBeCloseTo(0.05, 5);
  });
});

describe("knowledge map", () => {
  const nodes = ["a", "b", "c", "d"].map((id, i) => ({ id, name: id, position: i }));
  const edges = [
    { from_node_id: "a", to_node_id: "c" },
    { from_node_id: "b", to_node_id: "c" },
    { from_node_id: "c", to_node_id: "d" },
  ];
  it("prevents cycles", () => {
    expect(wouldCreateCycle(edges, "d", "a")).toBe(true);
    expect(wouldCreateCycle(edges, "a", "d")).toBe(false);
    expect(wouldCreateCycle(edges, "a", "a")).toBe(true);
  });
  it("lays out prerequisites above the concepts that need them", () => {
    expect(layoutLevels(nodes, edges)).toEqual([["a", "b"], ["c"], ["d"]]);
  });
  it("suggests concepts whose prerequisites are solid", () => {
    const mastery = new Map<string, Mastery>([
      ["a", { score: 0.9 } as Mastery],
      ["b", { score: 0.8 } as Mastery],
      ["c", { score: 0.4 } as Mastery],
    ]);
    expect(readyToLearn(nodes, edges, mastery)).toEqual(["c"]);
  });
});
