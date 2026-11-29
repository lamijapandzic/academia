import { foldText } from "./notes";

export type SearchKind = "note" | "document" | "formula" | "course" | "task" | "assessment";

export interface SearchItem {
  kind: SearchKind;
  id: string;
  title: string;
  /** Searchable body text (note text, extracted document text, formula description…). */
  body?: string;
  /** Short context shown under the title (course name, date…). */
  meta?: string;
  href: string;
}

export interface SearchHit extends SearchItem {
  score: number;
  /** Text around the first body match, with the match bounds inside it. */
  snippet: { text: string; start: number; end: number } | null;
}

/** Terms of a query; quoted phrases stay together: `"newton's law" force`. */
export function queryTerms(query: string): string[] {
  const terms: string[] = [];
  for (const m of query.matchAll(/"([^"]+)"|(\S+)/g)) {
    const t = foldText((m[1] ?? m[2] ?? "").trim());
    if (t) terms.push(t);
  }
  return terms;
}

function countOccurrences(haystack: string, needle: string, cap = 20): number {
  let n = 0;
  let i = haystack.indexOf(needle);
  while (i !== -1 && n < cap) {
    n++;
    i = haystack.indexOf(needle, i + needle.length);
  }
  return n;
}

/**
 * Index-time folding: keeps the original text next to its folded copy so
 * snippets show the real characters. Folding can change length (e.g. ﬁ), so
 * offsets are mapped back per character.
 */
function foldWithMap(text: string): { folded: string; map: number[] } {
  let folded = "";
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const f = foldText(text[i]!);
    for (let k = 0; k < f.length; k++) map.push(i);
    folded += f;
  }
  map.push(text.length);
  return { folded, map };
}

function makeSnippet(body: string, terms: string[], radius = 60): SearchHit["snippet"] {
  const { folded, map } = foldWithMap(body);
  let best = -1;
  let term = "";
  for (const t of terms) {
    const i = folded.indexOf(t);
    if (i !== -1 && (best === -1 || i < best)) {
      best = i;
      term = t;
    }
  }
  if (best === -1) return null;
  const start = map[best]!;
  const end = map[best + term.length] ?? body.length;
  const from = Math.max(0, start - radius);
  const to = Math.min(body.length, end + radius);
  const prefix = from > 0 ? "…" : "";
  const text = prefix + body.slice(from, to).replace(/\s+/g, " ") + (to < body.length ? "…" : "");
  // Recompute bounds after whitespace collapsing.
  const before = prefix + body.slice(from, start).replace(/\s+/g, " ");
  const match = body.slice(start, end).replace(/\s+/g, " ");
  return { text, start: before.length, end: before.length + match.length };
}

const KIND_BOOST: Record<SearchKind, number> = { course: 6, note: 4, formula: 3, document: 2, task: 2, assessment: 2 };

/**
 * Deterministic keyword search. Every term must match the title or body
 * (AND semantics). Title matches outrank body matches; prefix matches on
 * title words rank highest. Diacritics and case are ignored.
 */
export function searchItems(items: SearchItem[], query: string, limit = 30): SearchHit[] {
  const terms = queryTerms(query);
  if (!terms.length) return [];
  const hits: SearchHit[] = [];
  for (const item of items) {
    const title = foldText(item.title);
    const body = item.body ? foldText(item.body) : "";
    let score = 0;
    let ok = true;
    for (const t of terms) {
      const inTitle = title.includes(t);
      const bodyCount = body ? countOccurrences(body, t) : 0;
      if (!inTitle && !bodyCount) {
        ok = false;
        break;
      }
      if (inTitle) score += title === t ? 40 : new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(t)}`, "u").test(title) ? 25 : 12;
      score += Math.min(bodyCount, 10) * 2;
    }
    if (!ok) continue;
    score += KIND_BOOST[item.kind];
    hits.push({ ...item, score, snippet: item.body ? makeSnippet(item.body, terms) : null });
  }
  return hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, limit);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
