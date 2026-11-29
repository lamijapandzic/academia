import type { Note, RichNode } from "./types";

/* ------------------------------------------------------------------ */
/* Plain text                                                          */
/* ------------------------------------------------------------------ */

const BLOCKS = new Set(["paragraph", "heading", "blockquote", "codeBlock", "tableRow", "blockMath", "horizontalRule"]);

/** Plain-text projection of a rich-text document (search index, previews, version diffs). */
export function richTextToPlain(node: RichNode | null | undefined): string {
  if (!node) return "";
  const out: string[] = [];
  const walk = (n: RichNode) => {
    if (n.type === "text") out.push(n.text ?? "");
    else if (n.type === "hardBreak") out.push("\n");
    else if (n.type === "inlineMath" || n.type === "blockMath") out.push(String(n.attrs?.latex ?? ""));
    else if (n.type === "tableCell" || n.type === "tableHeader") {
      for (const c of n.content ?? []) walk(c);
      out.push("\t");
      return;
    }
    for (const c of n.content ?? []) walk(c);
    if (BLOCKS.has(n.type)) out.push("\n");
  };
  walk(node);
  return out
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function wordCount(text: string): number {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** First meaningful line(s) of a note for list previews. */
export function notePreview(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/* ------------------------------------------------------------------ */
/* Links between notes                                                 */
/* ------------------------------------------------------------------ */

/** Titles referenced as [[Title]] (or [[Title|label]]) in text. Case and spacing are preserved; duplicates removed. */
export function extractWikiLinks(text: string): string[] {
  const seen = new Map<string, string>();
  for (const m of text.matchAll(/\[\[([^\[\]\n|]{1,200})(?:\|[^\[\]\n]{0,200})?\]\]/g)) {
    const title = m[1]!.trim().replace(/\s+/g, " ");
    if (title && !seen.has(normaliseTitle(title))) seen.set(normaliseTitle(title), title);
  }
  return [...seen.values()];
}

export function normaliseTitle(title: string): string {
  return foldText(title).replace(/\s+/g, " ").trim();
}

/**
 * Resolves [[links]] in a note to note ids. Unresolved titles are returned
 * separately so the editor can offer to create them. Links to the note
 * itself and to archived notes are ignored.
 */
export function resolveNoteLinks(source: Pick<Note, "id" | "content_text">, notes: Pick<Note, "id" | "title" | "is_archived">[]) {
  const byTitle = new Map<string, string>();
  for (const n of notes) if (!n.is_archived && !byTitle.has(normaliseTitle(n.title))) byTitle.set(normaliseTitle(n.title), n.id);
  const targets = new Set<string>();
  const missing: string[] = [];
  for (const title of extractWikiLinks(source.content_text)) {
    const id = byTitle.get(normaliseTitle(title));
    if (id == null) missing.push(title);
    else if (id !== source.id) targets.add(id);
  }
  return { targetIds: [...targets], missing };
}

/** Which link rows to add and remove so the stored links match the resolved targets. */
export function diffLinks(existingTargetIds: string[], wantedTargetIds: string[]) {
  const have = new Set(existingTargetIds);
  const want = new Set(wantedTargetIds);
  return { add: [...want].filter((id) => !have.has(id)), remove: [...have].filter((id) => !want.has(id)) };
}

/* ------------------------------------------------------------------ */
/* Version history                                                     */
/* ------------------------------------------------------------------ */

/** Minimum gap between automatic snapshots, so typing doesn't flood the history. */
export const AUTOSAVE_SNAPSHOT_MS = 10 * 60 * 1000;

export function shouldSnapshot(opts: { lastSnapshotAt: string | null; now: Date; lastSnapshotText: string | null; text: string }): boolean {
  if (opts.lastSnapshotText != null && opts.lastSnapshotText === opts.text) return false;
  if (!opts.lastSnapshotAt) return true;
  return opts.now.getTime() - new Date(opts.lastSnapshotAt).getTime() >= AUTOSAVE_SNAPSHOT_MS;
}

/** Keep the history bounded: newest `keep` autosaves plus every manual/restore version. */
export function versionsToPrune<T extends { id: string; reason: string; created_at: string }>(versions: T[], keep = 50): string[] {
  const autos = versions.filter((v) => v.reason === "autosave").sort((a, b) => b.created_at.localeCompare(a.created_at));
  return autos.slice(keep).map((v) => v.id);
}

/** Line-level change summary between two plain-text versions. */
export function lineDiff(before: string, after: string): { type: "same" | "added" | "removed"; text: string }[] {
  const a = before.split("\n");
  const b = after.split("\n");
  // Longest common subsequence on lines (notes are small enough for O(n·m)).
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: { type: "same" | "added" | "removed"; text: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i]! });
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) out.push({ type: "removed", text: a[i++]! });
    else out.push({ type: "added", text: b[j++]! });
  }
  while (i < a.length) out.push({ type: "removed", text: a[i++]! });
  while (j < b.length) out.push({ type: "added", text: b[j++]! });
  return out;
}

/* ------------------------------------------------------------------ */
/* Markdown export                                                     */
/* ------------------------------------------------------------------ */

function inlineMarkdown(nodes: RichNode[] | undefined): string {
  return (nodes ?? [])
    .map((n) => {
      if (n.type === "hardBreak") return "  \n";
      if (n.type === "inlineMath") return `$${String(n.attrs?.latex ?? "")}$`;
      if (n.type !== "text") return inlineMarkdown(n.content);
      let t = n.text ?? "";
      const marks = new Set((n.marks ?? []).map((m) => m.type));
      if (marks.has("code")) return `\`${t}\``;
      if (marks.has("bold")) t = `**${t}**`;
      if (marks.has("italic")) t = `*${t}*`;
      if (marks.has("strike")) t = `~~${t}~~`;
      const link = n.marks?.find((m) => m.type === "link");
      if (link) t = `[${t}](${String(link.attrs?.href ?? "")})`;
      return t;
    })
    .join("");
}

function blockMarkdown(node: RichNode, depth: number): string[] {
  const indent = "  ".repeat(depth);
  switch (node.type) {
    case "doc":
      return (node.content ?? []).flatMap((c) => [...blockMarkdown(c, depth), ""]);
    case "heading":
      return [`${"#".repeat(Math.min(6, Number(node.attrs?.level ?? 1)))} ${inlineMarkdown(node.content)}`];
    case "paragraph":
      return [indent + inlineMarkdown(node.content)];
    case "blockquote":
      return (node.content ?? []).flatMap((c) => blockMarkdown(c, 0)).map((l) => `> ${l}`);
    case "codeBlock":
      return ["```" + String(node.attrs?.language ?? ""), inlineMarkdown(node.content), "```"];
    case "blockMath":
      return ["$$", String(node.attrs?.latex ?? ""), "$$"];
    case "horizontalRule":
      return ["---"];
    case "bulletList":
    case "orderedList":
    case "taskList":
      return (node.content ?? []).flatMap((item, i) => {
        const [first, ...rest] = item.content ?? [];
        const marker = node.type === "orderedList" ? `${i + 1}.` : node.type === "taskList" ? `- [${item.attrs?.checked ? "x" : " "}]` : "-";
        const head = `${indent}${marker} ${first ? inlineMarkdown(first.content) : ""}`;
        return [head, ...rest.flatMap((c) => blockMarkdown(c, depth + 1))];
      });
    case "table": {
      const rows = (node.content ?? []).map((r) => (r.content ?? []).map((c) => richTextToPlain(c).replace(/\|/g, "\\|").replace(/\n/g, " ")));
      if (!rows.length) return [];
      const width = Math.max(...rows.map((r) => r.length));
      const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? "").join(" | ")} |`;
      return [line(rows[0]!), `| ${Array.from({ length: width }, () => "---").join(" | ")} |`, ...rows.slice(1).map(line)];
    }
    default:
      return node.content ? (node.content ?? []).flatMap((c) => blockMarkdown(c, depth)) : [];
  }
}

export function noteToMarkdown(note: Pick<Note, "title" | "content">): string {
  const body = blockMarkdown(note.content, 0)
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return `# ${note.title}\n\n${body}\n`;
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

const h = (level: number, text: string): RichNode => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
const p = (text?: string): RichNode => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
const bullets = (...items: string[]): RichNode => ({ type: "bulletList", content: items.map((t) => ({ type: "listItem", content: [p(t)] })) });
const tasks = (...items: string[]): RichNode => ({ type: "taskList", content: items.map((t) => ({ type: "taskItem", attrs: { checked: false }, content: [p(t)] })) });

export interface NoteTemplate {
  id: string;
  name: string;
  description: string;
  build: () => RichNode;
}

export const NOTE_TEMPLATES: NoteTemplate[] = [
  { id: "blank", name: "Blank", description: "An empty page.", build: () => ({ type: "doc", content: [p()] }) },
  {
    id: "lecture",
    name: "Lecture notes",
    description: "Key ideas, definitions, examples and open questions.",
    build: () => ({ type: "doc", content: [h(2, "Key ideas"), bullets(""), h(2, "Definitions"), p(), h(2, "Examples"), p(), h(2, "Questions to follow up"), tasks("")] }),
  },
  {
    id: "cornell",
    name: "Cornell notes",
    description: "Cues, notes and a summary written after class.",
    build: () => ({ type: "doc", content: [h(2, "Cues and questions"), bullets(""), h(2, "Notes"), p(), h(2, "Summary"), p("Summarise the lecture in two or three sentences, in your own words.")] }),
  },
  {
    id: "problem_set",
    name: "Problem set",
    description: "Given, find, approach, solution and check for each problem.",
    build: () => ({ type: "doc", content: [h(2, "Problem 1"), p("Given:"), p("Find:"), p("Approach:"), p("Solution:"), p("Check (units, limits, sanity):")] }),
  },
  {
    id: "lab_report",
    name: "Lab report",
    description: "Aim, method, results, discussion and conclusion.",
    build: () => ({ type: "doc", content: [h(2, "Aim"), p(), h(2, "Method"), p(), h(2, "Results"), p(), h(2, "Discussion"), p(), h(2, "Conclusion"), p()] }),
  },
  {
    id: "reading",
    name: "Reading summary",
    description: "Source, main argument, evidence and your response.",
    build: () => ({ type: "doc", content: [h(2, "Source"), p(), h(2, "Main argument"), p(), h(2, "Evidence"), bullets(""), h(2, "My response"), p()] }),
  },
  {
    id: "exam_review",
    name: "Exam review",
    description: "Topics, formulas, weak spots and a practice checklist.",
    build: () => ({ type: "doc", content: [h(2, "Topics covered"), tasks(""), h(2, "Formulas to know"), p(), h(2, "Weak spots"), bullets(""), h(2, "Practice plan"), tasks("")] }),
  },
];

/* ------------------------------------------------------------------ */
/* Text folding (shared by search)                                     */
/* ------------------------------------------------------------------ */

/** Lower-cases and strips diacritics so "Čvrstoća" matches "cvrstoca"; đ → d. */
export function foldText(text: string): string {
  return text.toLowerCase().replace(/đ/g, "d").normalize("NFKD").replace(/[̀-ͯ]/g, "");
}
