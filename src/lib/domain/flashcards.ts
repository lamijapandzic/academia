/**
 * Card content helpers: cloze deletions ({{c1::answer::hint}}), reverse
 * pairs, and CSV / Anki plain-text import and export.
 */

const CLOZE_RE = /\{\{c(\d{1,2})::([\s\S]+?)(?:::([\s\S]*?))?\}\}/g;

/** Cloze numbers used in a text, ascending: "{{c2::b}} {{c1::a}}" → [1, 2]. */
export function clozeIndices(text: string): number[] {
  const set = new Set<number>();
  for (const m of text.matchAll(CLOZE_RE)) {
    const n = Number(m[1]);
    if (n >= 1 && n <= 50) set.add(n);
  }
  return [...set].sort((a, b) => a - b);
}

/**
 * The question and answer sides of one cloze card. The asked deletion is
 * shown as […] (or [hint]); other deletions show their text.
 */
export function renderCloze(text: string, index: number): { question: string; answer: string; asked: string[] } {
  const asked: string[] = [];
  const question = text.replace(CLOZE_RE, (_m, n: string, answer: string, hint?: string) => {
    if (Number(n) !== index) return answer;
    asked.push(answer);
    return hint ? `[${hint}]` : "[…]";
  });
  const answer = text.replace(CLOZE_RE, (_m, _n: string, ans: string) => ans);
  return { question, answer, asked };
}

export interface CardDraft {
  kind: "basic" | "reverse" | "cloze";
  front: string;
  back: string;
  cloze_index: number | null;
}

/**
 * Cards to create for one note: basic → 1 card; basic + reverse → 2 cards
 * (B→A as well); cloze → one card per deletion number.
 */
export function cardsFor(input: { front: string; back: string; reverse?: boolean }): CardDraft[] {
  const front = input.front.trim();
  const back = input.back.trim();
  const clozes = clozeIndices(front);
  if (clozes.length) return clozes.map((n) => ({ kind: "cloze", front, back, cloze_index: n }));
  const cards: CardDraft[] = [{ kind: "basic", front, back, cloze_index: null }];
  if (input.reverse && back) cards.push({ kind: "reverse", front: back, back: front, cloze_index: null });
  return cards;
}

/** What the reviewer sees for a stored card. */
export function cardSides(card: { kind: string; front: string; back: string; cloze_index: number | null }): { question: string; answer: string; extra: string } {
  if (card.kind === "cloze" && card.cloze_index) {
    const r = renderCloze(card.front, card.cloze_index);
    return { question: r.question, answer: r.answer, extra: card.back };
  }
  return { question: card.front, answer: card.back, extra: "" };
}

/* ------------------------------------------------------------------ */
/* CSV / TSV                                                            */
/* ------------------------------------------------------------------ */

/** RFC 4180-style parser (quotes, escaped quotes, newlines in quotes) for a given delimiter. */
export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
      continue;
    }
    if (c === '"' && field === "") quoted = true;
    else if (c === delimiter) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

function quote(field: string, delimiter: string): string {
  return /["\n\r]/.test(field) || field.includes(delimiter) ? `"${field.replace(/"/g, '""')}"` : field;
}

export function toDelimited(rows: string[][], delimiter: string): string {
  return rows.map((r) => r.map((f) => quote(f, delimiter)).join(delimiter)).join("\n") + "\n";
}

/** Strips the HTML Anki stores in fields, keeping line breaks and common entities. */
export function stripAnkiHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(div|p|li)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface ImportedCard {
  front: string;
  back: string;
  tags: string[];
}

/**
 * Imports CSV (comma or semicolon) or Anki "Notes in Plain Text" exports
 * (tab-separated, optional `#separator:` / `#html:` / `#tags column:` headers).
 * Columns: front, back, optional tags (space-separated). A header row
 * ("front,back") is skipped.
 */
export function importCards(text: string): { cards: ImportedCard[]; skipped: number; format: "anki" | "csv" | "tsv" } {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const headers = new Map<string, string>();
  while (lines.length && lines[0]!.startsWith("#")) {
    const m = /^#([a-z ]+):(.*)$/i.exec(lines.shift()!);
    if (m) headers.set(m[1]!.trim().toLowerCase(), m[2]!.trim());
  }
  const body = lines.join("\n");
  const sepName = headers.get("separator")?.toLowerCase();
  const delimiter =
    sepName === "tab" ? "\t" : sepName === "comma" ? "," : sepName === "semicolon" ? ";" : sepName === "pipe" ? "|" : body.includes("\t") ? "\t" : body.split("\n")[0]!.includes(";") && !body.split("\n")[0]!.includes(",") ? ";" : ",";
  const anki = headers.size > 0;
  const html = anki ? headers.get("html") !== "false" : false;
  const tagsCol = headers.get("tags column") ? Number(headers.get("tags column")) - 1 : 2;
  const rows = parseDelimited(body, delimiter);
  if (rows.length && /^front$/i.test(rows[0]![0]?.trim() ?? "") && /^back$/i.test(rows[0]![1]?.trim() ?? "")) rows.shift();
  const cards: ImportedCard[] = [];
  let skipped = 0;
  for (const r of rows) {
    const clean = (s: string | undefined) => (html ? stripAnkiHtml(s ?? "") : (s ?? "").trim());
    const front = clean(r[0]).slice(0, 4000);
    const back = clean(r[1]).slice(0, 4000);
    if (!front || (!back && !clozeIndices(front).length)) {
      skipped++;
      continue;
    }
    const tags = (r[tagsCol] ?? "")
      .split(/\s+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20);
    cards.push({ front, back, tags });
  }
  return { cards, skipped, format: anki ? "anki" : delimiter === "\t" ? "tsv" : "csv" };
}

/** Anki-importable plain text (tab-separated with headers). Reverse cards are exported once, from their basic side. */
export function exportAnki(cards: { kind: string; front: string; back: string; tags: string[] }[]): string {
  const seen = new Set<string>();
  const rows: string[][] = [];
  for (const c of cards) {
    if (c.kind === "reverse") continue;
    const key = `${c.front}\u0000${c.back}`;
    if (seen.has(key)) continue; // cloze siblings share one note
    seen.add(key);
    rows.push([c.front, c.back, c.tags.join(" ")]);
  }
  return `#separator:tab\n#html:false\n#tags column:3\n${toDelimited(rows, "\t")}`;
}

export function exportCsv(cards: { kind: string; front: string; back: string; tags: string[] }[]): string {
  const rows = [["front", "back", "tags"], ...cards.filter((c) => c.kind !== "reverse").map((c) => [c.front, c.back, c.tags.join(" ")])];
  const seen = new Set<string>();
  return toDelimited(
    rows.filter((r) => {
      const k = r.join("\u0000");
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }),
    ",",
  );
}
