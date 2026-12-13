import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { HADITHS } from "@/content/hadiths";
import { canonicalJson, contentChecksum, sha256Hex } from "./checksum";

describe("sha256Hex", () => {
  it.each(["", "abc", "a".repeat(55), "a".repeat(56), "a".repeat(64), "a".repeat(1000), "Džennet — şükür — إِنَّمَا الْأَعْمَالُ"])("matches node crypto for %#", (s) => {
    expect(sha256Hex(s)).toBe(createHash("sha256").update(s, "utf8").digest("hex"));
  });
});

describe("contentChecksum", () => {
  it("ignores key order and review metadata, but not text", () => {
    const h = HADITHS[0];
    const reordered = Object.fromEntries(Object.entries(h).reverse());
    expect(contentChecksum(reordered)).toBe(contentChecksum(h));
    expect(contentChecksum({ ...h, verification: { status: "published", reviewer: "x", verifiedAt: "y" } })).toBe(contentChecksum(h));
    expect(contentChecksum({ ...h, text: { ...h.text, bs: h.text.bs + "." } })).not.toBe(contentChecksum(h));
    expect(canonicalJson({ b: 1, a: [1, { d: null, c: "x" }] })).toBe('{"a":[1,{"c":"x","d":null}],"b":1}');
  });
});
