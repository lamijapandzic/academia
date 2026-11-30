import { expect, test, type Page } from "@playwright/test";

async function demo(page: Page) {
  await page.goto("/local?mode=demo");
  await expect(page).toHaveURL(/\/overview/);
}

test.describe("Phase 6", () => {
  test.skip(({ isMobile }) => isMobile, "Covered on desktop.");

  test("planner proposes blocks for review, adds the chosen ones, and they show in the calendar", async ({ page }) => {
    await demo(page);
    await page.goto("/planner");
    await page.getByRole("button", { name: "Plan the next two weeks" }).first().click();
    const sheet = page.getByRole("dialog");
    const blocks = sheet.getByRole("list", { name: "Proposed blocks" }).getByRole("listitem");
    await expect(blocks.first()).toBeVisible();
    const total = await blocks.count();
    await blocks.first().getByRole("checkbox").click();
    await sheet.getByRole("button", { name: `Add ${total - 1} block${total - 1 === 1 ? "" : "s"}` }).click();
    await expect(page.getByText(`${total - 1} study block`)).toBeVisible();
    await expect(page.getByRole("list", { name: "Plan" })).toContainText("planner");

    await page.goto("/calendar?view=agenda");
    await expect(page.getByRole("button", { name: /Mechanics: past paper questions/ }).first()).toBeVisible();
  });

  test("focus room saves focused time", async ({ page }) => {
    await page.clock.install();
    await demo(page);
    await page.goto("/focus");
    await page.getByRole("radio", { name: "Stopwatch" }).click();
    await page.getByRole("button", { name: "Start" }).click();
    await page.clock.runFor(3 * 60_000);
    await expect(page.getByRole("timer")).toContainText("03:0");
    await page.getByRole("button", { name: "Finish" }).click();
    await expect(page.getByText("3 focused minutes saved")).toBeVisible();
  });

  test("exam center explains readiness; analytics and notifications render from data", async ({ page }) => {
    await demo(page);
    await page.goto("/exams");
    await expect(page.getByRole("list", { name: "How it's calculated" })).toContainText("Concept mastery");
    await expect(page.getByRole("heading", { name: "Revision plan" })).toBeVisible();

    await page.goto("/analytics");
    await expect(page.getByRole("region", { name: "Key figures" })).toContainText("Study time");
    await page.getByText("Show as table").first().click();
    await expect(page.getByRole("table", { name: "Study time per day" })).toBeVisible();

    await page.goto("/overview");
    await expect(page.getByRole("heading", { name: "Daily briefing" })).toBeVisible();
    await page.getByRole("button", { name: /^Notifications/ }).click();
    await expect(page.getByRole("list", { name: "Notifications" })).toBeVisible();
  });
});
