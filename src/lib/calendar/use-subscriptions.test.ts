import { describe, expect, it } from "vitest";
import { AUTO_REFRESH_MS, isStale, subscriptionUid } from "./use-subscriptions";

describe("calendar subscriptions", () => {
  it("is stale when never synced or older than the refresh interval", () => {
    const now = Date.parse("2026-12-02T12:00:00Z");
    expect(isStale({ last_synced_at: null }, now)).toBe(true);
    expect(isStale({ last_synced_at: new Date(now - AUTO_REFRESH_MS - 1).toISOString() }, now)).toBe(true);
    expect(isStale({ last_synced_at: new Date(now - 60_000).toISOString() }, now)).toBe(false);
  });
  it("namespaces event ids per subscription", () => {
    expect(subscriptionUid("s1", "abc@google.com", 0)).toBe("sub:s1:abc@google.com");
    expect(subscriptionUid("s1", null, 4)).toBe("sub:s1:n4");
    expect(subscriptionUid("s1", "x".repeat(600), 0).length).toBe(500);
  });
});
