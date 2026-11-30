import { describe, expect, it } from "vitest";
import { parseBlocks } from "./rich-answer";

describe("parseBlocks", () => {
  it("splits paragraphs, headings, lists, code and display math", () => {
    const text = "## Idea\nMomentum is conserved [1].\nStill same paragraph.\n\n- first\n- second\n1. one\n\n$$\np = mv\n$$\n```\ncode()\n```";
    expect(parseBlocks(text)).toEqual([
      { type: "heading", text: "Idea" },
      { type: "p", text: "Momentum is conserved [1]. Still same paragraph." },
      { type: "list", ordered: false, items: ["first", "second"] },
      { type: "list", ordered: true, items: ["one"] },
      { type: "math", text: "p = mv" },
      { type: "code", text: "code()" },
    ]);
  });
  it("treats <script> as plain text (rendered by React, never as HTML)", () => {
    expect(parseBlocks("<script>alert(1)</script>")).toEqual([{ type: "p", text: "<script>alert(1)</script>" }]);
  });
});
