import { describe, expect, it } from "vitest";
import { CONTENT_MODE, isVisible } from "./mode";

describe("content mode", () => {
  it("defaults to production, so unreviewed texts are never shown by accident", () => {
    expect(process.env.NEXT_PUBLIC_CONTENT_MODE).toBeUndefined();
    expect(CONTENT_MODE).toBe("production");
    expect(isVisible({ status: "awaiting_verification", reviewer: null, verifiedAt: null })).toBe(false);
    expect(isVisible({ status: "published", reviewer: "R", verifiedAt: "2026-12-01" })).toBe(true);
  });
});
