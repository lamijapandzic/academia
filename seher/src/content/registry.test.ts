import { describe, expect, it } from "vitest";
import { HADITHS } from "./hadiths";
import { registry } from "./registry";
import { effectiveStatus, reviewKey, visibleStatus } from "./review";

describe("content registry", () => {
  const reg = registry();

  it("has unique, well-formed keys and a checksum for every religious text", () => {
    const keys = reg.map((r) => r.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const r of reg) {
      expect(r.key).toMatch(/^[a-z_]+:[a-z0-9-]+$/);
      expect(r.checksum).toMatch(/^[0-9a-f]{64}$/);
      expect(r.reference.length).toBeGreaterThan(0);
    }
    expect(reg.filter((r) => r.kind === "hadith")).toHaveLength(HADITHS.length);
    expect(reg.some((r) => r.key === "template:night-7")).toBe(true);
    expect(reg.some((r) => r.key.startsWith("template:prayer"))).toBe(false);
  });

  it("publishes only the exact approved text", () => {
    const h = HADITHS[0];
    const key = reviewKey("hadith", h.id);
    const entry = reg.find((r) => r.key === key)!;
    expect(effectiveStatus({}, key, h, h.verification.status)).toBe("awaiting_verification");
    expect(effectiveStatus({ [key]: entry.checksum }, key, h, h.verification.status)).toBe("published");
    expect(effectiveStatus({ [key]: "0".repeat(64) }, key, h, h.verification.status)).toBe("awaiting_verification");
  });

  it("shows unreviewed content only in preview mode", () => {
    expect(visibleStatus("awaiting_verification", "preview")).toBe(true);
    expect(visibleStatus("awaiting_verification", "production")).toBe(false);
    expect(visibleStatus("published", "production")).toBe(true);
    expect(visibleStatus("draft", "preview")).toBe(false);
  });
});
