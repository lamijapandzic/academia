import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { seed } from "./helpers";

const PAGES = ["/", "/prayer", "/calendar", "/calendar?view=upcoming", "/calendar/laylat-al-qadr", "/ramadan", "/duas", "/hadith", "/tasbih", "/tasbih/zikr", "/tracker", "/settings", "/settings/notifications", "/admin"];

for (const theme of ["light", "dark"] as const) {
  for (const path of PAGES) {
    test(`a11y ${theme} ${path}`, async ({ page }) => {
      await seed(page, { theme });
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(300);
      const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    });
  }
}

test("a11y onboarding", async ({ page }) => {
  await page.goto("/");
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
});
