import { describe, expect, it } from "vitest";
import { safeNext, signupSchema } from "./auth-schemas";

describe("safeNext", () => {
  it("allows relative paths", () => {
    expect(safeNext("/courses/abc?tab=people")).toBe("/courses/abc?tab=people");
  });
  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "", null])("rejects %s", (v) => {
    expect(safeNext(v)).toBe("/overview");
  });
});

describe("signupSchema", () => {
  it("requires a valid email and an 8+ character password", () => {
    expect(signupSchema.safeParse({ email: "a@b.co", password: "12345678" }).success).toBe(true);
    expect(signupSchema.safeParse({ email: "nope", password: "12345678" }).success).toBe(false);
    expect(signupSchema.safeParse({ email: "a@b.co", password: "short" }).success).toBe(false);
  });
});
