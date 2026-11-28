import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = [
  { name: "landing", path: "/" },
  { name: "sign in", path: "/login" },
  { name: "overview", path: "/overview", demo: true },
  { name: "courses", path: "/courses", demo: true },
  { name: "course workspace", path: "/courses/d0000000-0000-4000-8000-0000000000c1", demo: true },
  { name: "settings", path: "/settings?tab=appearance", demo: true },
];

for (const p of pages) {
  test(`${p.name} has no serious accessibility violations`, async ({ page }) => {
    if (p.demo) await page.goto("/local?mode=demo");
    await page.goto(p.path);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serious.map((v) => `${v.id}: ${v.help} (${v.nodes.length}) → ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
}
