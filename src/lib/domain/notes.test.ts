import { describe, expect, it } from "vitest";
import {
  diffLinks,
  extractWikiLinks,
  foldText,
  lineDiff,
  NOTE_TEMPLATES,
  noteToMarkdown,
  resolveNoteLinks,
  richTextToPlain,
  shouldSnapshot,
  versionsToPrune,
  wordCount,
} from "./notes";
import type { RichNode } from "./types";

const doc: RichNode = {
  type: "doc",
  content: [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Kinematics" }] },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Velocity is " },
        { type: "text", text: "rate", marks: [{ type: "bold" }] },
        { type: "text", text: " of change: " },
        { type: "inlineMath", attrs: { latex: "v = \\frac{dx}{dt}" } },
      ],
    },
    { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "See [[Dynamics]]" }] }] }] },
    { type: "taskList", content: [{ type: "taskItem", attrs: { checked: true }, content: [{ type: "paragraph", content: [{ type: "text", text: "Review" }] }] }] },
    { type: "blockMath", attrs: { latex: "x(t) = x_0 + v t" } },
  ],
};

describe("richTextToPlain", () => {
  it("flattens blocks, keeps math source and separates lines", () => {
    expect(richTextToPlain(doc)).toBe("Kinematics\nVelocity is rate of change: v = \\frac{dx}{dt}\nSee [[Dynamics]]\nReview\nx(t) = x_0 + v t");
  });
  it("handles empty documents", () => {
    expect(richTextToPlain({ type: "doc", content: [] })).toBe("");
    expect(richTextToPlain(null)).toBe("");
  });
  it("counts words", () => {
    expect(wordCount("Hello,  world — 42 !")).toBe(3);
  });
});

describe("links", () => {
  it("extracts [[links]] with aliases, de-duplicated case-insensitively", () => {
    expect(extractWikiLinks("See [[Dynamics]], [[dynamics|this]] and [[ Energy  methods ]]; not [[]] or [x]")).toEqual(["Dynamics", "Energy methods"]);
  });
  it("resolves titles ignoring case/diacritics, skips self, archived and reports missing", () => {
    const notes = [
      { id: "a", title: "Kinematics", is_archived: false },
      { id: "b", title: "Čvrstoća materijala", is_archived: false },
      { id: "c", title: "Old", is_archived: true },
    ];
    const r = resolveNoteLinks({ id: "a", content_text: "[[kinematics]] [[cvrstoca materijala]] [[Old]] [[New idea]]" }, notes);
    expect(r.targetIds).toEqual(["b"]);
    expect(r.missing).toEqual(["Old", "New idea"]);
  });
  it("diffs stored links", () => {
    expect(diffLinks(["a", "b"], ["b", "c"])).toEqual({ add: ["c"], remove: ["a"] });
  });
});

describe("version history", () => {
  const now = new Date("2026-11-30T10:00:00Z");
  it("snapshots the first save, then at most every 10 minutes, and never unchanged text", () => {
    expect(shouldSnapshot({ lastSnapshotAt: null, now, lastSnapshotText: null, text: "a" })).toBe(true);
    expect(shouldSnapshot({ lastSnapshotAt: "2026-11-30T09:55:00Z", now, lastSnapshotText: "a", text: "ab" })).toBe(false);
    expect(shouldSnapshot({ lastSnapshotAt: "2026-11-30T09:50:00Z", now, lastSnapshotText: "a", text: "ab" })).toBe(true);
    expect(shouldSnapshot({ lastSnapshotAt: "2026-11-30T08:00:00Z", now, lastSnapshotText: "a", text: "a" })).toBe(false);
  });
  it("prunes only old autosaves", () => {
    const v = (id: string, reason: string, m: number) => ({ id, reason, created_at: `2026-11-30T10:${String(m).padStart(2, "0")}:00Z` });
    expect(versionsToPrune([v("1", "autosave", 1), v("2", "manual", 2), v("3", "autosave", 3), v("4", "autosave", 4)], 2)).toEqual(["1"]);
  });
  it("diffs lines", () => {
    expect(lineDiff("a\nb\nc", "a\nc\nd")).toEqual([
      { type: "same", text: "a" },
      { type: "removed", text: "b" },
      { type: "same", text: "c" },
      { type: "added", text: "d" },
    ]);
  });
});

describe("markdown export", () => {
  it("exports headings, marks, math, lists, tasks", () => {
    expect(noteToMarkdown({ title: "Physics", content: doc })).toBe(
      "# Physics\n\n## Kinematics\n\nVelocity is **rate** of change: $v = \\frac{dx}{dt}$\n\n- See [[Dynamics]]\n\n- [x] Review\n\n$$\nx(t) = x_0 + v t\n$$\n",
    );
  });
  it("exports tables", () => {
    const table: RichNode = {
      type: "doc",
      content: [
        {
          type: "table",
          content: [
            { type: "tableRow", content: [{ type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Q" }] }] }, { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Unit" }] }] }] },
            { type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "v" }] }] }, { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "m/s" }] }] }] },
          ],
        },
      ],
    };
    expect(noteToMarkdown({ title: "T", content: table })).toBe("# T\n\n| Q | Unit |\n| --- | --- |\n| v | m/s |\n");
  });
});

describe("templates and folding", () => {
  it("every template builds a valid doc", () => {
    for (const t of NOTE_TEMPLATES) expect(t.build().type).toBe("doc");
  });
  it("folds Bosnian diacritics", () => {
    expect(foldText("Čćšđž ČĆŠĐŽ")).toBe("ccsdz ccsdz");
  });
});
