import { describe, expect, it } from "vitest";
import { buildCitations, chunkSource, citedNumbers, rankChunks, selectContext, tokenize, type SourceText } from "./retrieval";
import { normaliseExtractedText } from "./documents";

const physics: SourceText = {
  id: "d1",
  kind: "document",
  title: "Lecture 3",
  text: "Newton's second law relates net force to acceleration.\fMomentum is conserved in a closed system.\nThe impulse equals the change in momentum.",
};
const notes: SourceText = { id: "n1", kind: "note", title: "Energy", text: "Kinetic energy is one half m v squared. Work changes kinetic energy." };

describe("retrieval", () => {
  it("tokenizes without stop words and diacritics", () => {
    expect(tokenize("The Čvrstoća of a beam, i/o")).toEqual(["cvrstoca", "beam"]);
  });

  it("chunks by page and keeps page numbers", () => {
    const chunks = chunkSource(physics);
    expect(chunks.map((c) => c.page)).toEqual([1, 2]);
    expect(chunks[1]!.text).toContain("impulse");
  });

  it("splits long text into overlapping chunks within the size", () => {
    const sentence = "Entropy measures disorder in a system. ";
    const long: SourceText = { id: "n2", kind: "note", title: "Thermo", text: sentence.repeat(100) };
    const chunks = chunkSource(long, 400, 80);
    expect(chunks.length).toBeGreaterThan(5);
    for (const c of chunks) expect(c.text.length).toBeLessThanOrEqual(480);
    // Overlap: each chunk after the first starts with text from the previous one.
    expect(chunks[0]!.text.slice(-40)).toContain(chunks[1]!.text.slice(0, 20).trim().split(" ")[0]);
  });

  it("ranks the matching chunk first with BM25", () => {
    const chunks = [...chunkSource(physics), ...chunkSource(notes)];
    const top = rankChunks(chunks, "how is momentum conserved?", 3);
    expect(top[0]!.chunk.page).toBe(2);
    expect(rankChunks(chunks, "the of and", 3)).toEqual([]);
  });

  it("selects numbered context within the budget, falling back to leading chunks", () => {
    const ctx = selectContext([physics, notes], "kinetic energy", { k: 2 });
    expect(ctx[0]).toMatchObject({ n: 1, chunk: { source_id: "n1" } });
    const fallback = selectContext([physics, notes], "summarise", { k: 3 });
    expect(fallback.length).toBe(3);
  });

  it("builds citations only for excerpts that were provided", () => {
    const ctx = selectContext([physics], "momentum impulse");
    expect(citedNumbers("Momentum is conserved [1]. See also [1, 3] and [7].")).toEqual([1, 3, 7]);
    const { citations, invalid } = buildCitations("Momentum is conserved [1] (also [9]).", ctx);
    expect(citations).toHaveLength(1);
    expect(citations[0]).toMatchObject({ n: 1, source_id: "d1", page: 2 });
    expect(invalid).toEqual([9]);
  });

  it("keeps page breaks through text normalisation", () => {
    expect(normaliseExtractedText("Page one\n\f\nPage two")).toBe("Page one\n\f\nPage two");
  });
});
