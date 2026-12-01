import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = [
  { name: "landing", path: "/" },
  { name: "sign in", path: "/login" },
  { name: "overview", path: "/overview", demo: true },
  { name: "courses", path: "/courses", demo: true },
  { name: "course workspace", path: "/courses/d0000000-0000-4000-8000-0000000000c1", demo: true },
  { name: "settings", path: "/settings?tab=appearance", demo: true },
  { name: "course grades", path: "/courses/d0000000-0000-4000-8000-0000000000c1?tab=grades", demo: true },
  { name: "grades", path: "/grades", demo: true },
  { name: "tasks", path: "/tasks", demo: true },
  { name: "task board", path: "/tasks?layout=board", demo: true },
  { name: "calendar week", path: "/calendar", demo: true },
  { name: "calendar month", path: "/calendar?view=month", demo: true },
  { name: "calendar semester", path: "/calendar?view=semester", demo: true },
  { name: "attendance", path: "/attendance", demo: true },
  { name: "goals", path: "/goals", demo: true },
  { name: "academic progress", path: "/progress", demo: true },
  { name: "course catalog", path: "/courses/catalog", demo: true },
  { name: "notes", path: "/notes", demo: true },
  { name: "note editor", path: "/notes/d0000000-0000-4000-8000-710000000001", demo: true },
  { name: "library", path: "/library", demo: true },
  { name: "formulas", path: "/formulas", demo: true },
  { name: "study studio", path: "/study-studio", demo: true },
  { name: "course tutor", path: "/courses/d0000000-0000-4000-8000-0000000000c1?tab=tutor", demo: true },
  { name: "flashcards", path: "/flashcards", demo: true },
  { name: "deck", path: "/flashcards/d0000000-0000-4000-8000-830000000001", demo: true },
  { name: "flashcard review", path: "/flashcards/review", demo: true },
  { name: "practice", path: "/practice", demo: true },
  { name: "practice set", path: "/practice/d0000000-0000-4000-8000-860000000001", demo: true },
  { name: "mistakes", path: "/mistakes", demo: true },
  { name: "knowledge map", path: "/knowledge-map", demo: true },
  { name: "planner", path: "/planner", demo: true },
  { name: "focus room", path: "/focus", demo: true },
  { name: "exam center", path: "/exams", demo: true },
  { name: "analytics", path: "/analytics", demo: true },
  { name: "writing", path: "/writing", demo: true },
  { name: "writing project", path: "/writing/d0000000-0000-4000-8000-a20000000001", demo: true },
  { name: "lectures", path: "/lectures", demo: true },
  { name: "lecture", path: "/lectures/d0000000-0000-4000-8000-a30000000001", demo: true },
  { name: "lecture recorder", path: "/lectures/record", demo: true },
  { name: "opportunities", path: "/opportunities", demo: true },
  { name: "portfolio", path: "/portfolio", demo: true },
  { name: "finance", path: "/finance", demo: true },
  { name: "study groups", path: "/groups", demo: true },
  { name: "integrations", path: "/integrations", demo: true },
  { name: "public portfolio", path: "/p/someone" },
  { name: "settings account", path: "/settings?tab=account", demo: true },
  { name: "settings academic", path: "/settings?tab=academic", demo: true },
  { name: "course notes", path: "/courses/d0000000-0000-4000-8000-0000000000c1?tab=notes", demo: true },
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
