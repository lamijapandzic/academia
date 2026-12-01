import { describe, expect, it } from "vitest";
import { clientIp, createLimiter, isCrossOrigin } from "./rate-limit";

describe("createLimiter", () => {
  it("allows up to max requests per window and reports when to retry", () => {
    const l = createLimiter({ windowMs: 60_000, max: 2 });
    expect(l.check("a", 0).ok).toBe(true);
    expect(l.check("a", 1000).ok).toBe(true);
    const third = l.check("a", 2000);
    expect(third).toEqual({ ok: false, retryAfterSeconds: 58 });
    expect(l.check("b", 2000).ok).toBe(true);
    expect(l.check("a", 60_001).ok).toBe(true);
  });
  it("keeps memory bounded", () => {
    const l = createLimiter({ windowMs: 1000, max: 1, maxKeys: 100 });
    for (let i = 0; i < 1000; i++) l.check(`k${i}`, i);
    expect(l.size()).toBeLessThanOrEqual(100);
  });
});

describe("request helpers", () => {
  it("reads the first forwarded hop", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers())).toBe("local");
  });
  it("detects cross-origin requests", () => {
    expect(isCrossOrigin(new Headers({ origin: "https://evil.test" }), "https://app.test")).toBe(true);
    expect(isCrossOrigin(new Headers({ origin: "https://app.test" }), "https://app.test")).toBe(false);
    expect(isCrossOrigin(new Headers({ "sec-fetch-site": "cross-site" }), "https://app.test")).toBe(true);
    expect(isCrossOrigin(new Headers(), "https://app.test")).toBe(false);
  });
});
