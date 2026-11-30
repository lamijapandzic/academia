import { foldText } from "./notes";
import type { Question, QuestionOutcome, QuestionResponse } from "./types";

/**
 * Deterministic grading for practice questions. Free-response answers are
 * never auto-graded: they stay "pending" until the student self-assesses or
 * asks for an AI estimate, both clearly labelled as estimates.
 */

export interface Graded {
  outcome: QuestionOutcome;
  points: number | null;
  /** Short explanation of how the score was decided. */
  reason: string;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Parses "9,81", "9.81", "1e-3", "1 234.5" and "−3" (Unicode minus). */
export function parseNumber(input: string): number | null {
  const s = input.trim().replace(/−/g, "-").replace(/\s+/g, "");
  if (!s) return null;
  const normalised = /^-?\d+,\d+$/.test(s) ? s.replace(",", ".") : s.replace(/,(?=\d{3}\b)/g, "");
  const n = Number(normalised);
  return Number.isFinite(n) ? n : null;
}

function normaliseText(s: string, caseSensitive: boolean) {
  const t = s.trim().replace(/\s+/g, " ").replace(/[.!?]+$/, "");
  return caseSensitive ? t : foldText(t);
}

export function gradeQuestion(q: Pick<Question, "kind" | "choices" | "answer" | "points">, r: QuestionResponse | null | undefined): Graded {
  const pts = q.points;
  const empty =
    !r ||
    ((q.kind === "single_choice" || q.kind === "multiple_choice") && !(r.choice_ids?.length ?? 0)) ||
    (q.kind === "true_false" && (r.truth == null)) ||
    (q.kind === "numeric" && (r.value == null || Number.isNaN(r.value))) ||
    ((q.kind === "short_text" || q.kind === "free_response") && !r.text?.trim());
  if (empty) return { outcome: "unanswered", points: 0, reason: "No answer given." };

  switch (q.kind) {
    case "single_choice": {
      const correct = q.choices.find((c) => c.correct);
      const ok = Boolean(correct && r!.choice_ids!.length === 1 && r!.choice_ids![0] === correct.id);
      return ok ? { outcome: "correct", points: pts, reason: "Correct choice." } : { outcome: "incorrect", points: 0, reason: `The correct answer is “${correct?.text ?? "?"}”.` };
    }
    case "multiple_choice": {
      // Partial credit: +1 per correct pick, −1 per wrong pick, floored at 0, scaled to the number of correct options.
      const correctIds = new Set(q.choices.filter((c) => c.correct).map((c) => c.id));
      const picked = new Set(r!.choice_ids);
      let score = 0;
      for (const id of picked) score += correctIds.has(id) ? 1 : -1;
      const fraction = correctIds.size ? Math.max(0, score) / correctIds.size : 0;
      if (fraction === 1 && picked.size === correctIds.size) return { outcome: "correct", points: pts, reason: "All correct options, no wrong ones." };
      if (fraction > 0) return { outcome: "partial", points: round2(pts * fraction), reason: `Partial credit: ${Math.max(0, score)} of ${correctIds.size} (wrong picks cancel right ones).` };
      return { outcome: "incorrect", points: 0, reason: "No credit: wrong picks outweigh right ones." };
    }
    case "true_false": {
      const ok = r!.truth === q.answer.truth;
      return ok ? { outcome: "correct", points: pts, reason: "Correct." } : { outcome: "incorrect", points: 0, reason: `The statement is ${q.answer.truth ? "true" : "false"}.` };
    }
    case "numeric": {
      const target = q.answer.value;
      if (target == null) return { outcome: "pending", points: null, reason: "No reference value set for this question." };
      const tol = q.answer.tolerance ?? 0;
      const allowed = q.answer.tolerance_type === "relative" ? Math.abs(target) * tol : tol;
      const diff = Math.abs(r!.value! - target);
      const ok = diff <= allowed + 1e-12 * Math.max(1, Math.abs(target));
      const unit = q.answer.unit ? ` ${q.answer.unit}` : "";
      const tolText = tol ? ` (± ${q.answer.tolerance_type === "relative" ? `${round2(tol * 100)}%` : `${tol}${unit}`})` : "";
      return ok ? { outcome: "correct", points: pts, reason: `Within tolerance of ${target}${unit}${tolText}.` } : { outcome: "incorrect", points: 0, reason: `Expected ${target}${unit}${tolText}; you entered ${r!.value}${unit}.` };
    }
    case "short_text": {
      const cs = Boolean(q.answer.case_sensitive);
      const given = normaliseText(r!.text!, cs);
      const accepted = q.answer.accepted ?? [];
      const ok = accepted.some((a) => normaliseText(a, cs) === given);
      return ok ? { outcome: "correct", points: pts, reason: "Matches an accepted answer." } : { outcome: "incorrect", points: 0, reason: accepted.length ? `Accepted answers: ${accepted.join(" / ")}.` : "No accepted answers set." };
    }
    case "free_response":
      return { outcome: "pending", points: null, reason: "Not auto-graded. Compare with the model answer and assess yourself, or ask for an AI estimate." };
  }
}

export interface AttemptSummary {
  scorePoints: number;
  /** Points available on auto-graded and assessed questions. */
  gradedMax: number;
  pendingPoints: number;
  totalMax: number;
  percent: number | null;
  byNode: Map<string | null, { earned: number; max: number; count: number }>;
}

/** Totals for an attempt. Pending free responses are excluded from the percentage and reported separately. */
export function summarize(questions: Pick<Question, "id" | "points" | "node_id">[], results: Map<string, Pick<Graded, "outcome" | "points">>): AttemptSummary {
  let score = 0;
  let gradedMax = 0;
  let pending = 0;
  let total = 0;
  const byNode = new Map<string | null, { earned: number; max: number; count: number }>();
  for (const q of questions) {
    total += q.points;
    const res = results.get(q.id);
    if (!res || res.outcome === "pending" || res.points == null) {
      pending += q.points;
      continue;
    }
    gradedMax += q.points;
    score += res.points;
    const b = byNode.get(q.node_id) ?? { earned: 0, max: 0, count: 0 };
    byNode.set(q.node_id, { earned: b.earned + res.points, max: b.max + q.points, count: b.count + 1 });
  }
  return { scorePoints: round2(score), gradedMax: round2(gradedMax), pendingPoints: round2(pending), totalMax: round2(total), percent: gradedMax ? round2((score / gradedMax) * 100) : null, byNode };
}

/** Seeded Fisher–Yates shuffle (mulberry32), so a mock exam's order is reproducible from its attempt id. */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Remaining seconds of a timed attempt (0 when over). */
export function remainingSeconds(startedAt: string, limitMinutes: number | null, now: Date): number | null {
  if (!limitMinutes) return null;
  return Math.max(0, Math.round((new Date(startedAt).getTime() + limitMinutes * 60_000 - now.getTime()) / 1000));
}
