import { describe, expect, it } from "vitest";
import { queryTerms, searchItems, type SearchItem } from "./search";

const items: SearchItem[] = [
  { kind: "note", id: "n1", title: "Kinematics", body: "Velocity and acceleration. Newton's second law links force and acceleration.", href: "/notes/n1" },
  { kind: "formula", id: "f1", title: "Newton's second law", body: "F = ma", href: "/formulas" },
  { kind: "document", id: "d1", title: "Lecture 3", body: "Čvrstoća materijala i naprezanje", href: "/library" },
  { kind: "course", id: "c1", title: "Physics I", href: "/courses/c1" },
];

describe("search", () => {
  it("parses quoted phrases", () => {
    expect(queryTerms('"second law"  Force')).toEqual(["second law", "force"]);
  });
  it("requires every term and ranks title matches first", () => {
    const hits = searchItems(items, "second law");
    expect(hits.map((h) => h.id)).toEqual(["f1", "n1"]);
    expect(searchItems(items, "velocity force").map((h) => h.id)).toEqual(["n1"]);
    expect(searchItems(items, "velocity zebra")).toEqual([]);
  });
  it("ignores diacritics and returns a snippet with the original text", () => {
    const [hit] = searchItems(items, "cvrstoca");
    expect(hit?.id).toBe("d1");
    expect(hit?.snippet?.text.slice(hit.snippet.start, hit.snippet.end)).toBe("Čvrstoća");
  });
  it("returns nothing for an empty query", () => {
    expect(searchItems(items, "   ")).toEqual([]);
  });
  it("matches title prefixes", () => {
    expect(searchItems(items, "phys")[0]?.id).toBe("c1");
  });
});
