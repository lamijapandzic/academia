import { retrievability } from "./fsrs";
import { foldText } from "./notes";
import type { Flashcard, KnowledgeEdge, KnowledgeNode, Mistake, MistakeCategory, QuestionAttempt, Question } from "./types";

/* ------------------------------------------------------------------ */
/* Mistake patterns                                                     */
/* ------------------------------------------------------------------ */

export const MISTAKE_CATEGORY_LABEL: Record<MistakeCategory, string> = {
  conceptual: "Concept not understood",
  calculation: "Calculation error",
  careless: "Careless slip",
  misread: "Misread the question",
  memory: "Forgot a fact or formula",
  method: "Wrong method",
  time: "Ran out of time",
  other: "Other",
};

export interface MistakePattern {
  kind: "category" | "topic";
  key: string;
  label: string;
  count: number;
  unresolved: number;
  /** Mistakes in the last `windowDays`. */
  recent: number;
  recurring: boolean;
}

/**
 * Groups mistakes by category and by topic (concept, or free-text topic,
 * case/diacritic-insensitive). A pattern is "recurring" when it happened at
 * least `threshold` times within `windowDays`.
 */
export function mistakePatterns(mistakes: Mistake[], nodes: Pick<KnowledgeNode, "id" | "name">[], today: string, opts: { windowDays?: number; threshold?: number } = {}): MistakePattern[] {
  const windowDays = opts.windowDays ?? 30;
  const threshold = opts.threshold ?? 3;
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - windowDays * 86_400_000).toISOString().slice(0, 10);
  const groups = new Map<string, MistakePattern>();
  const add = (kind: MistakePattern["kind"], key: string, label: string, m: Mistake) => {
    const id = `${kind}:${key}`;
    const g = groups.get(id) ?? { kind, key, label, count: 0, unresolved: 0, recent: 0, recurring: false };
    g.count++;
    if (!m.resolved_at) g.unresolved++;
    if (m.occurred_on >= since) g.recent++;
    groups.set(id, g);
  };
  for (const m of mistakes) {
    add("category", m.category, MISTAKE_CATEGORY_LABEL[m.category], m);
    const node = m.node_id ? nodes.find((n) => n.id === m.node_id) : null;
    if (node) add("topic", `node:${node.id}`, node.name, m);
    else if (m.topic?.trim()) add("topic", `text:${foldText(m.topic.trim())}`, m.topic.trim(), m);
  }
  for (const g of groups.values()) g.recurring = g.recent >= threshold;
  return [...groups.values()].sort((a, b) => Number(b.recurring) - Number(a.recurring) || b.recent - a.recent || b.count - a.count || a.label.localeCompare(b.label));
}

/* ------------------------------------------------------------------ */
/* Mastery estimates                                                    */
/* ------------------------------------------------------------------ */

export interface MasteryEvidence {
  /** Mean predicted recall of the concept's reviewed flashcards today (FSRS). */
  recall: number | null;
  reviewedCards: number;
  /** Practice results with recency weights. */
  practiceCorrect: number;
  practiceTotal: number;
  unresolvedMistakes: number;
}

export interface Mastery {
  /** 0–1, or null when there is no evidence at all. */
  score: number | null;
  level: "none" | "weak" | "developing" | "solid" | "strong";
  evidence: MasteryEvidence;
  explanation: string;
}

const HALF_LIFE_DAYS = 30;

/**
 * Evidence-based mastery for one concept. Practice uses a Beta(1,1) prior with
 * recency-weighted results (half-life 30 days); flashcards contribute their
 * FSRS recall probability; each unresolved mistake lowers the estimate a
 * little. Every number in the explanation comes from the student's own data.
 */
export function conceptMastery(
  nodeId: string,
  data: { cards: Flashcard[]; questions: Pick<Question, "id" | "node_id" | "points">[]; attempts: (Pick<QuestionAttempt, "question_id" | "outcome" | "points_awarded"> & { at: string })[]; mistakes: Mistake[] },
  now: Date,
): Mastery {
  const cards = data.cards.filter((c) => c.node_id === nodeId && c.state !== "new" && c.last_review && !c.suspended);
  const recall = cards.length ? cards.reduce((s, c) => s + retrievability((now.getTime() - new Date(c.last_review!).getTime()) / 86_400_000, c.stability), 0) / cards.length : null;

  const qById = new Map(data.questions.filter((q) => q.node_id === nodeId).map((q) => [q.id, q]));
  let wCorrect = 0;
  let wTotal = 0;
  let n = 0;
  for (const a of data.attempts) {
    const q = qById.get(a.question_id);
    if (!q || a.points_awarded == null || a.outcome === "pending" || a.outcome === "unanswered") continue;
    const ageDays = Math.max(0, (now.getTime() - new Date(a.at).getTime()) / 86_400_000);
    const w = Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
    wCorrect += w * (a.points_awarded / q.points);
    wTotal += w;
    n++;
  }
  const unresolved = data.mistakes.filter((m) => m.node_id === nodeId && !m.resolved_at).length;
  const evidence: MasteryEvidence = { recall, reviewedCards: cards.length, practiceCorrect: Math.round(wCorrect * 10) / 10, practiceTotal: n, unresolvedMistakes: unresolved };

  if (recall == null && n === 0) return { score: null, level: "none", evidence, explanation: unresolved ? `No practice or reviews yet; ${unresolved} open mistake${unresolved === 1 ? "" : "s"}.` : "No practice or flashcard reviews linked to this concept yet." };

  const practice = n ? (wCorrect + 1) / (wTotal + 2) : null;
  const parts = [practice, recall].filter((x): x is number => x != null);
  // Practice is weighted by how much of it there is; flashcard recall by number of cards.
  const wp = practice != null ? Math.min(1, n / 5) + 0.5 : 0;
  const wr = recall != null ? Math.min(1, cards.length / 5) + 0.5 : 0;
  let score = parts.length === 2 ? (practice! * wp + recall! * wr) / (wp + wr) : parts[0]!;
  score = Math.max(0, score - 0.05 * Math.min(unresolved, 4));

  const level = score >= 0.85 ? "strong" : score >= 0.7 ? "solid" : score >= 0.5 ? "developing" : "weak";
  const bits: string[] = [];
  if (n) bits.push(`${n} practice answer${n === 1 ? "" : "s"} (${Math.round(((wCorrect + 1) / (wTotal + 2)) * 100)}% weighted, recent ones count more)`);
  if (recall != null) bits.push(`${cards.length} flashcard${cards.length === 1 ? "" : "s"} with ${Math.round(recall * 100)}% predicted recall today`);
  if (unresolved) bits.push(`${unresolved} open mistake${unresolved === 1 ? "" : "s"} (−${Math.min(unresolved, 4) * 5} points)`);
  return { score, level, evidence, explanation: `Based on ${bits.join(", ")}.` };
}

/* ------------------------------------------------------------------ */
/* Knowledge map structure                                              */
/* ------------------------------------------------------------------ */

/** True when adding from → to would create a cycle of prerequisites. */
export function wouldCreateCycle(edges: Pick<KnowledgeEdge, "from_node_id" | "to_node_id">[], from: string, to: string): boolean {
  if (from === to) return true;
  // Is `from` reachable from `to`?
  const out = new Map<string, string[]>();
  for (const e of edges) out.set(e.from_node_id, [...(out.get(e.from_node_id) ?? []), e.to_node_id]);
  const stack = [to];
  const seen = new Set<string>();
  while (stack.length) {
    const n = stack.pop()!;
    if (n === from) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    stack.push(...(out.get(n) ?? []));
  }
  return false;
}

/**
 * Layered layout: a concept sits one level below its deepest prerequisite.
 * Within a level, nodes are ordered by the average position of their
 * prerequisites to reduce crossings (one barycentre pass), then by position.
 */
export function layoutLevels(nodes: Pick<KnowledgeNode, "id" | "position" | "name">[], edges: Pick<KnowledgeEdge, "from_node_id" | "to_node_id">[]): string[][] {
  const ids = new Set(nodes.map((n) => n.id));
  const preds = new Map<string, string[]>();
  for (const e of edges) if (ids.has(e.from_node_id) && ids.has(e.to_node_id)) preds.set(e.to_node_id, [...(preds.get(e.to_node_id) ?? []), e.from_node_id]);
  const level = new Map<string, number>();
  const visiting = new Set<string>();
  const depth = (id: string): number => {
    if (level.has(id)) return level.get(id)!;
    if (visiting.has(id)) return 0; // defensive: cycles are prevented on insert
    visiting.add(id);
    const d = Math.max(-1, ...(preds.get(id) ?? []).map(depth)) + 1;
    visiting.delete(id);
    level.set(id, d);
    return d;
  };
  for (const n of nodes) depth(n.id);
  const byPos = new Map(nodes.map((n) => [n.id, n]));
  const levels: string[][] = [];
  for (const n of [...nodes].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))) (levels[level.get(n.id)!] ??= []).push(n.id);
  for (let i = 1; i < levels.length; i++) {
    const prevIndex = new Map((levels[i - 1] ?? []).map((id, k) => [id, k]));
    const bary = (id: string) => {
      const ps = (preds.get(id) ?? []).map((p) => prevIndex.get(p)).filter((x): x is number => x != null);
      return ps.length ? ps.reduce((s, x) => s + x, 0) / ps.length : Number.POSITIVE_INFINITY;
    };
    levels[i] = [...(levels[i] ?? [])].sort((a, b) => bary(a) - bary(b) || byPos.get(a)!.position - byPos.get(b)!.position);
  }
  return levels.filter(Boolean);
}

/** Concepts whose prerequisites are all solid but which are not yet solid — good next study targets. */
export function readyToLearn(nodes: Pick<KnowledgeNode, "id">[], edges: Pick<KnowledgeEdge, "from_node_id" | "to_node_id">[], mastery: Map<string, Mastery>): string[] {
  const solid = (id: string) => (mastery.get(id)?.score ?? 0) >= 0.7;
  return nodes
    .map((n) => n.id)
    .filter((id) => !solid(id) && edges.filter((e) => e.to_node_id === id).every((e) => solid(e.from_node_id)));
}
