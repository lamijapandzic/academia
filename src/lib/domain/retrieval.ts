import { PAGE_BREAK } from "./documents";
import { foldText } from "./notes";
import type { AiCitation } from "./types";

/**
 * Deterministic retrieval for grounded AI answers: sources are split into
 * overlapping chunks, ranked with BM25 against the question, and the best
 * chunks are numbered so the model can cite them as [1], [2]…
 * Runs in the browser (sources live there in local mode), so only the
 * selected excerpts are sent to the server — never whole libraries.
 */

export interface SourceText {
  id: string;
  kind: "note" | "document";
  title: string;
  text: string;
}

export interface Chunk {
  source_id: string;
  source_kind: "note" | "document";
  title: string;
  page: number | null;
  text: string;
  /** Position of the chunk within its source (for stable ordering). */
  index: number;
}

const STOP = new Set(
  "a an and are as at be but by for from has have how i in is it its of on or that the this to was what when where which who why will with you your je i u na da se za od do su ili koji sta šta kako".split(" "),
);

export function tokenize(text: string): string[] {
  return foldText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 1 && !STOP.has(w));
}

/**
 * Splits text into chunks of about `size` characters on paragraph and
 * sentence boundaries, with `overlap` characters carried over so an idea
 * that spans a boundary is retrievable from either side. PDF page breaks
 * (form feeds) start a new chunk and set the page number.
 */
export function chunkSource(source: SourceText, size = 1200, overlap = 200): Chunk[] {
  const pages = source.kind === "document" && source.text.includes(PAGE_BREAK) ? source.text.split(PAGE_BREAK) : [source.text];
  const chunks: Chunk[] = [];
  pages.forEach((pageText, p) => {
    const page = pages.length > 1 ? p + 1 : null;
    const units = pageText
      .split(/\n+/)
      .flatMap((para) => (para.length > size ? para.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [para] : [para]))
      .map((u) => u.trim())
      .filter(Boolean);
    let current = "";
    const push = () => {
      if (current.trim()) chunks.push({ source_id: source.id, source_kind: source.kind, title: source.title, page, text: current.trim(), index: chunks.length });
    };
    for (const unit of units) {
      if (current && current.length + unit.length + 1 > size) {
        push();
        current = current.length > overlap ? current.slice(-overlap).replace(/^\S*\s/, "") : "";
      }
      // Very long units without sentence punctuation are hard-split.
      if (unit.length > size) {
        for (let i = 0; i < unit.length; i += size - overlap) {
          current = unit.slice(i, i + size);
          push();
        }
        current = "";
        continue;
      }
      current = current ? `${current}\n${unit}` : unit;
    }
    push();
  });
  return chunks;
}

/** Okapi BM25 over chunks; title words count toward every chunk of a source. */
export function rankChunks(chunks: Chunk[], query: string, k = 8, opts: { k1?: number; b?: number } = {}): { chunk: Chunk; score: number }[] {
  const q = [...new Set(tokenize(query))];
  if (!q.length || !chunks.length) return [];
  const k1 = opts.k1 ?? 1.2;
  const b = opts.b ?? 0.75;
  const docs = chunks.map((c) => tokenize(`${c.title} ${c.text}`));
  const avg = docs.reduce((s, d) => s + d.length, 0) / docs.length || 1;
  const df = new Map<string, number>();
  for (const d of docs) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const N = docs.length;
  const scored = docs.map((d, i) => {
    const tf = new Map<string, number>();
    for (const t of d) tf.set(t, (tf.get(t) ?? 0) + 1);
    let score = 0;
    for (const t of q) {
      const f = tf.get(t) ?? 0;
      if (!f) continue;
      const n = df.get(t) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / avg));
    }
    return { chunk: chunks[i]!, score };
  });
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b2) => b2.score - a.score || a.chunk.index - b2.chunk.index)
    .slice(0, k);
}

export interface NumberedSource {
  n: number;
  chunk: Chunk;
}

/**
 * Picks the excerpts for a question: top BM25 chunks within a character
 * budget, numbered in rank order. When nothing matches (e.g. "summarise
 * this"), falls back to the first chunks of each source so the model still
 * has context.
 */
export function selectContext(sources: SourceText[], question: string, opts: { k?: number; budget?: number } = {}): NumberedSource[] {
  const k = opts.k ?? 8;
  const budget = opts.budget ?? 12000;
  const chunks = sources.flatMap((s) => chunkSource(s));
  let ranked = rankChunks(chunks, question, k * 2).map((r) => r.chunk);
  if (!ranked.length) ranked = chunks.filter((c) => c.index < 2).slice(0, k);
  const picked: NumberedSource[] = [];
  let used = 0;
  for (const chunk of ranked) {
    if (picked.length >= k) break;
    if (used + chunk.text.length > budget && picked.length) continue;
    picked.push({ n: picked.length + 1, chunk });
    used += chunk.text.length;
  }
  return picked;
}

/** Citation numbers actually used in an answer, e.g. "… [2][3] and [2, 4]". */
export function citedNumbers(answer: string): number[] {
  const out = new Set<number>();
  for (const m of answer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) for (const n of m[1]!.split(",")) out.add(Number(n.trim()));
  return [...out].sort((a, b) => a - b);
}

/**
 * Citations for the numbers the answer used. Numbers that don't correspond to
 * a provided excerpt are reported as invalid instead of being shown as real
 * sources — the UI flags them.
 */
export function buildCitations(answer: string, context: NumberedSource[]): { citations: AiCitation[]; invalid: number[] } {
  const byN = new Map(context.map((c) => [c.n, c.chunk]));
  const citations: AiCitation[] = [];
  const invalid: number[] = [];
  for (const n of citedNumbers(answer)) {
    const c = byN.get(n);
    if (!c) {
      invalid.push(n);
      continue;
    }
    citations.push({ n, source_id: c.source_id, source_kind: c.source_kind, title: c.title, page: c.page, excerpt: c.text.slice(0, 600) });
  }
  return { citations, invalid };
}
