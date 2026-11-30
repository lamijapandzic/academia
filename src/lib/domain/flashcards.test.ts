import { describe, expect, it } from "vitest";
import { cardsFor, cardSides, clozeIndices, exportAnki, exportCsv, importCards, parseDelimited, renderCloze, stripAnkiHtml } from "./flashcards";

describe("cloze", () => {
  const text = "{{c1::Newton}}'s {{c2::second::which?}} law: {{c1::F = ma}}";
  it("finds deletion numbers", () => {
    expect(clozeIndices(text)).toEqual([1, 2]);
    expect(clozeIndices("no cloze")).toEqual([]);
  });
  it("hides only the asked deletion, showing hints", () => {
    expect(renderCloze(text, 1)).toEqual({ question: "[…]'s second law: […]", answer: "Newton's second law: F = ma", asked: ["Newton", "F = ma"] });
    expect(renderCloze(text, 2).question).toBe("Newton's [which?] law: F = ma");
  });
  it("creates one card per deletion; basic and reverse otherwise", () => {
    expect(cardsFor({ front: text, back: "extra" }).map((c) => [c.kind, c.cloze_index])).toEqual([
      ["cloze", 1],
      ["cloze", 2],
    ]);
    expect(cardsFor({ front: "Q", back: "A", reverse: true })).toEqual([
      { kind: "basic", front: "Q", back: "A", cloze_index: null },
      { kind: "reverse", front: "A", back: "Q", cloze_index: null },
    ]);
    expect(cardSides({ kind: "cloze", front: text, back: "extra", cloze_index: 2 })).toEqual({ question: "Newton's [which?] law: F = ma", answer: "Newton's second law: F = ma", extra: "extra" });
  });
});

describe("import / export", () => {
  it("parses quoted CSV with commas, quotes and newlines", () => {
    expect(parseDelimited('a,"b, c"\n"he said ""hi""","line1\nline2"\n', ",")).toEqual([
      ["a", "b, c"],
      ['he said "hi"', "line1\nline2"],
    ]);
  });
  it("imports CSV with a header row and tags, skipping incomplete rows", () => {
    const r = importCards('front,back,tags\nWhat is g?,9.81 m/s²,physics constants\nOnly front,,\n"{{c1::Paris}} is the capital",,geo\n');
    expect(r.format).toBe("csv");
    expect(r.cards).toEqual([
      { front: "What is g?", back: "9.81 m/s²", tags: ["physics", "constants"] },
      { front: "{{c1::Paris}} is the capital", back: "", tags: ["geo"] },
    ]);
    expect(r.skipped).toBe(1);
  });
  it("imports Anki plain-text exports with HTML", () => {
    const anki = "#separator:tab\n#html:true\n#tags column:3\nCapital of <b>France</b>\tParis<br>(city)\tgeo europe\n";
    expect(importCards(anki)).toEqual({ cards: [{ front: "Capital of France", back: "Paris\n(city)", tags: ["geo", "europe"] }], skipped: 0, format: "anki" });
    expect(stripAnkiHtml("a &amp; b&nbsp;&lt;c&gt;")).toBe("a & b <c>");
  });
  it("round-trips through Anki and CSV export, without reverse or cloze duplicates", () => {
    const cards = [
      { kind: "basic", front: "Q, 1", back: 'A "1"', tags: ["t"] },
      { kind: "reverse", front: 'A "1"', back: "Q, 1", tags: ["t"] },
      { kind: "cloze", front: "{{c1::x}} {{c2::y}}", back: "", tags: [] },
      { kind: "cloze", front: "{{c1::x}} {{c2::y}}", back: "", tags: [] },
    ];
    const anki = exportAnki(cards);
    expect(importCards(anki).cards).toEqual([
      { front: "Q, 1", back: 'A "1"', tags: ["t"] },
      { front: "{{c1::x}} {{c2::y}}", back: "", tags: [] },
    ]);
    expect(importCards(exportCsv(cards)).cards).toHaveLength(2);
  });
});
