import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { ALL_NAV_ITEMS } from "./navigation";

describe("navigation routes", () => {
  it("every sidebar item has a page", () => {
    for (const item of ALL_NAV_ITEMS) {
      const file = path.join(import.meta.dirname, "..", "app", "(workspace)", "(shell)", item.href.slice(1), "page.tsx");
      expect(existsSync(file), `${item.href} is missing ${file}`).toBe(true);
    }
  });
});
