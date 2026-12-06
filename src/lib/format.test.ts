import { afterEach, describe, expect, it } from "vitest";
import { formatDate, greetingKey, setDisplayLocale } from "./format";

describe("display locale", () => {
  afterEach(() => setDisplayLocale("en-GB"));
  it("formats dates in the interface language", () => {
    expect(formatDate("2026-12-02", { day: "numeric", month: "long" })).toBe("2 December");
    setDisplayLocale("tr-TR");
    expect(formatDate("2026-12-02", { day: "numeric", month: "long" })).toBe("2 Aralık");
    setDisplayLocale("bs-BA");
    expect(formatDate("2026-12-02", { day: "numeric", month: "long" })).toMatch(/^2\.? decembar$/);
  });
  it("falls back when a runtime has no Bosnian locale data", async () => {
    const { resolveLocale } = await import("./format");
    expect(resolveLocale("bs-BA", (l) => l !== "bs-BA")).toBe("sr-Latn-BA");
    expect(resolveLocale("bs-BA", () => false)).toBe("en-GB");
    expect(resolveLocale("tr-TR", () => true)).toBe("tr-TR");
  });
  it("picks the greeting for the time of day", () => {
    expect(greetingKey(8 * 60)).toBe("greeting.morning");
    expect(greetingKey(14 * 60)).toBe("greeting.afternoon");
    expect(greetingKey(20 * 60)).toBe("greeting.evening");
    expect(greetingKey(2 * 60)).toBe("greeting.evening");
  });
});
