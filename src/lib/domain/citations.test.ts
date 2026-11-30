import { describe, expect, it } from "vitest";
import { bibliography, checkCitations, citedKeys, formatReference, inTextCitation, parseBibtex, suggestCitationKey, toBibtex } from "./citations";
import type { Reference } from "./types";

const base = { doi: null, url: null, accessed: null, edition: null, isbn: null, publisher: null, volume: null, issue: null, pages: null, container_title: null } as const;
const article = {
  ...base,
  type: "article" as const,
  citation_key: "smith2020",
  title: "Learning in context: A field study of RNA folding",
  authors: [
    { family: "Smith", given: "Jane Anne" },
    { family: "Jones", given: "Robert" },
  ],
  year: 2020,
  container_title: "Journal of Biology",
  volume: "12",
  issue: "3",
  pages: "45-67",
  doi: "10.1000/jb.2020.3",
} satisfies Partial<Reference>;
const book = { ...base, type: "book" as const, citation_key: "curie1904", title: "Radioactive substances", authors: [{ family: "Curie", given: "Marie" }], year: 1904, publisher: "Chemical News Office" };

describe("reference formatting", () => {
  it("APA 7", () => {
    expect(formatReference(article, "apa")).toBe("Smith, J. A., & Jones, R. (2020). Learning in context: A field study of RNA folding. *Journal of Biology*, *12*(3), 45–67. https://doi.org/10.1000/jb.2020.3");
    expect(formatReference(book, "apa")).toBe("Curie, M. (1904). *Radioactive substances*. Chemical News Office.");
    expect(formatReference({ ...book, year: null }, "apa")).toContain("(n.d.)");
  });
  it("MLA 9", () => {
    expect(formatReference(article, "mla")).toBe("Smith, Jane Anne, and Robert Jones. “Learning in context: A field study of RNA folding.” *Journal of Biology*, vol. 12, no. 3, 2020, pp. 45–67, https://doi.org/10.1000/jb.2020.3.");
    expect(formatReference(book, "mla")).toBe("Curie, Marie. *Radioactive substances*. Chemical News Office, 1904.");
  });
  it("Chicago author-date", () => {
    expect(formatReference(article, "chicago")).toBe("Smith, Jane Anne, and Robert Jones. 2020. “Learning in context: A field study of RNA folding.” *Journal of Biology* 12 (3): 45–67. https://doi.org/10.1000/jb.2020.3.");
  });
  it("Harvard", () => {
    expect(formatReference(article, "harvard")).toBe("Smith, J. A. and Jones, R. (2020) ‘Learning in context: A field study of RNA folding’, *Journal of Biology*, 12(3), pp. 45–67. doi:10.1000/jb.2020.3.");
  });
  it("IEEE", () => {
    expect(formatReference(article, "ieee", 1)).toBe("[1] J. A. Smith and R. Jones, “Learning in context: A field study of RNA folding,” *Journal of Biology*, vol. 12, no. 3, pp. 45–67, 2020, doi: 10.1000/jb.2020.3.");
  });
  it("in-text citations", () => {
    expect(inTextCitation(article, "apa")).toBe("(Smith & Jones, 2020)");
    expect(inTextCitation(article, "harvard")).toBe("(Smith and Jones, 2020)");
    expect(inTextCitation(article, "chicago")).toBe("(Smith and Jones 2020)");
    expect(inTextCitation(book, "mla")).toBe("(Curie)");
    expect(inTextCitation({ ...article, authors: [...article.authors, { family: "Lee", given: null }] }, "apa")).toBe("(Smith et al., 2020)");
    expect(inTextCitation(article, "ieee", 2)).toBe("[2]");
  });
  it("orders bibliographies alphabetically, or by citation for IEEE", () => {
    expect(bibliography([article, book], "apa").map((s) => s.slice(0, 5))).toEqual(["Curie", "Smith"]);
    expect(bibliography([article, book], "ieee", ["curie1904"]).map((s) => s.slice(0, 7))).toEqual(["[1] M. ", "[2] J. "]);
  });
});

describe("citations in drafts", () => {
  it("finds [@keys] in order and checks them against the library", () => {
    const text = "As shown [@smith2020, p. 4] and [@curie1904; @smith2020], also [@ghost].";
    expect(citedKeys(text)).toEqual(["smith2020", "curie1904", "ghost"]);
    expect(checkCitations(text, [{ citation_key: "smith2020" }, { citation_key: "curie1904" }, { citation_key: "unused" }])).toEqual({ cited: ["smith2020", "curie1904", "ghost"], missing: ["ghost"], uncited: ["unused"] });
  });
  it("suggests unique keys", () => {
    expect(suggestCitationKey({ authors: [{ family: "Ćurić", given: null }], year: 2021, title: "x" }, new Set())).toBe("curic2021");
    expect(suggestCitationKey({ authors: article.authors, year: 2020, title: "x" }, new Set(["smith2020"]))).toBe("smith2020a");
  });
});

describe("BibTeX", () => {
  it("parses common entries, nested braces and quoted values", () => {
    const bib = `@article{smith2020,
  author = {Smith, Jane Anne and Robert Jones},
  title = {Learning in {RNA} folding},
  journal = "Journal of Biology",
  year = 2020, volume = {12}, number = {3}, pages = {45--67},
  doi = {https://doi.org/10.1000/jb.2020.3}
}
@comment{ignored}
@book{noTitle, author = {X}}`;
    const r = parseBibtex(bib);
    expect(r.skipped).toBe(1);
    expect(r.entries[0]).toMatchObject({
      type: "article",
      citation_key: "smith2020",
      title: "Learning in RNA folding",
      authors: [
        { family: "Smith", given: "Jane Anne" },
        { family: "Jones", given: "Robert" },
      ],
      year: 2020,
      container_title: "Journal of Biology",
      pages: "45–67",
      doi: "10.1000/jb.2020.3",
    });
  });
  it("round-trips through export", () => {
    const parsed = parseBibtex(toBibtex([article, book])).entries;
    expect(parsed.map((e) => [e.citation_key, e.type, e.year, e.authors.length])).toEqual([
      ["smith2020", "article", 2020, 2],
      ["curie1904", "book", 1904, 1],
    ]);
  });
});
