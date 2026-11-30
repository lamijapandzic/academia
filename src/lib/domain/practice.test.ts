import { describe, expect, it } from "vitest";
import { gradeQuestion, parseNumber, remainingSeconds, seededShuffle, summarize } from "./practice";
import type { Question } from "./types";

const q = (over: Partial<Question>): Pick<Question, "kind" | "choices" | "answer" | "points"> => ({ kind: "single_choice", choices: [], answer: {}, points: 2, ...over });
const choices = [
  { id: "a", text: "A", correct: true },
  { id: "b", text: "B", correct: false },
  { id: "c", text: "C", correct: true },
  { id: "d", text: "D", correct: false },
];

describe("grading", () => {
  it("single choice", () => {
    expect(gradeQuestion(q({ choices }), { choice_ids: ["a"] }).outcome).toBe("correct");
    expect(gradeQuestion(q({ choices }), { choice_ids: ["b"] })).toMatchObject({ outcome: "incorrect", points: 0 });
    expect(gradeQuestion(q({ choices }), { choice_ids: [] }).outcome).toBe("unanswered");
  });
  it("multiple choice with partial credit and penalties", () => {
    const mq = q({ kind: "multiple_choice", choices });
    expect(gradeQuestion(mq, { choice_ids: ["a", "c"] })).toMatchObject({ outcome: "correct", points: 2 });
    expect(gradeQuestion(mq, { choice_ids: ["a"] })).toMatchObject({ outcome: "partial", points: 1 });
    expect(gradeQuestion(mq, { choice_ids: ["a", "b"] })).toMatchObject({ outcome: "incorrect", points: 0 });
    expect(gradeQuestion(mq, { choice_ids: ["a", "c", "d"] })).toMatchObject({ outcome: "partial", points: 1 });
  });
  it("true/false", () => {
    expect(gradeQuestion(q({ kind: "true_false", answer: { truth: false } }), { truth: false }).outcome).toBe("correct");
    expect(gradeQuestion(q({ kind: "true_false", answer: { truth: false } }), { truth: null }).outcome).toBe("unanswered");
  });
  it("numeric with absolute and relative tolerance, including floating-point edges", () => {
    const abs = q({ kind: "numeric", answer: { value: 9.81, tolerance: 0.05, unit: "m/s²" } });
    expect(gradeQuestion(abs, { value: 9.86 }).outcome).toBe("correct");
    expect(gradeQuestion(abs, { value: 9.87 })).toMatchObject({ outcome: "incorrect", reason: expect.stringContaining("Expected 9.81 m/s²") });
    const rel = q({ kind: "numeric", answer: { value: 200, tolerance: 0.02, tolerance_type: "relative" } });
    expect(gradeQuestion(rel, { value: 204 }).outcome).toBe("correct");
    expect(gradeQuestion(rel, { value: 204.1 }).outcome).toBe("incorrect");
    expect(gradeQuestion(q({ kind: "numeric", answer: { value: 0.3 } }), { value: 0.1 + 0.2 }).outcome).toBe("correct");
  });
  it("short text ignores case, diacritics, spacing and trailing punctuation unless case-sensitive", () => {
    const st = q({ kind: "short_text", answer: { accepted: ["Čvrstoća", "strength"] } });
    expect(gradeQuestion(st, { text: "  cvrstoca. " }).outcome).toBe("correct");
    expect(gradeQuestion(q({ kind: "short_text", answer: { accepted: ["NaCl"], case_sensitive: true } }), { text: "nacl" }).outcome).toBe("incorrect");
  });
  it("never auto-grades free responses", () => {
    expect(gradeQuestion(q({ kind: "free_response", answer: { model_answer: "x" } }), { text: "my essay" })).toMatchObject({ outcome: "pending", points: null });
  });
  it("parses numbers in common formats", () => {
    expect(["9,81", "9.81", "1e-3", "−3", "1,234.5", "", "abc"].map(parseNumber)).toEqual([9.81, 9.81, 0.001, -3, 1234.5, null, null]);
  });
});

describe("attempts", () => {
  it("summarises points, excludes pending from the percentage and groups by concept", () => {
    const qs = [
      { id: "1", points: 2, node_id: "n1" },
      { id: "2", points: 2, node_id: "n1" },
      { id: "3", points: 6, node_id: null },
    ];
    const s = summarize(
      qs,
      new Map([
        ["1", { outcome: "correct", points: 2 }],
        ["2", { outcome: "partial", points: 1 }],
        ["3", { outcome: "pending", points: null }],
      ]),
    );
    expect(s).toMatchObject({ scorePoints: 3, gradedMax: 4, pendingPoints: 6, totalMax: 10, percent: 75 });
    expect(s.byNode.get("n1")).toEqual({ earned: 3, max: 4, count: 2 });
  });
  it("shuffles reproducibly per seed", () => {
    const items = Array.from({ length: 10 }, (_, i) => i);
    expect(seededShuffle(items, "attempt-1")).toEqual(seededShuffle(items, "attempt-1"));
    expect(seededShuffle(items, "attempt-1")).not.toEqual(seededShuffle(items, "attempt-2"));
    expect([...seededShuffle(items, "x")].sort((a, b) => a - b)).toEqual(items);
  });
  it("counts down the time limit", () => {
    const start = "2026-12-01T10:00:00Z";
    expect(remainingSeconds(start, 30, new Date("2026-12-01T10:10:00Z"))).toBe(1200);
    expect(remainingSeconds(start, 30, new Date("2026-12-01T11:00:00Z"))).toBe(0);
    expect(remainingSeconds(start, null, new Date())).toBeNull();
  });
});
