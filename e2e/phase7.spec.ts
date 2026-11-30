import { expect, test, type Page } from "@playwright/test";

async function demo(page: Page) {
  await page.goto("/local?mode=demo");
  await expect(page).toHaveURL(/\/overview/);
}

test.describe("Phase 7", () => {
  test.skip(({ isMobile }) => isMobile, "Covered on desktop.");

  test("writing project shows draft statistics and the reference library formats citations", async ({ page }) => {
    await demo(page);
    await page.goto("/writing");
    await page.getByRole("link", { name: /Clarity in science writing/ }).click();
    await expect(page.getByRole("region", { name: "Draft statistics" })).toContainText("Reading ease");
    await page.goto("/writing");
    await page.getByRole("tab", { name: "References" }).click();
    const refs = page.getByRole("list", { name: "References" });
    await expect(refs).toContainText("Gopen");
    await expect(refs).toContainText("American Scientist");
  });

  test("lectures list and markers; course lectures tab", async ({ page }) => {
    await demo(page);
    await page.goto("/lectures");
    await page.getByRole("link", { name: /Work and energy/ }).click();
    await expect(page.getByRole("region", { name: "Moments" })).toContainText("Definition of work");
    await page.goto("/courses/d0000000-0000-4000-8000-0000000000c1?tab=lectures");
    await expect(page.getByRole("link", { name: /Work and energy/ })).toBeVisible();
  });

  test("opportunities board and finance budgets", async ({ page }) => {
    await demo(page);
    await page.goto("/opportunities");
    await expect(page.getByRole("region", { name: "Preparing" })).toContainText("Merit scholarship (sample)");
    await expect(page.getByText("1/3 requirements ready")).toBeVisible();

    await page.goto("/finance");
    await page.getByRole("button", { name: "Expense" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Amount").fill("12.50");
    await dialog.getByLabel("Description").fill("Lab coat");
    await dialog.getByRole("button", { name: "Add" }).click();
    await expect(page.getByRole("list", { name: "Transactions" })).toContainText("Lab coat");
  });

  test("portfolio items stay private in a browser-only workspace; groups need an account", async ({ page }) => {
    await demo(page);
    await page.goto("/portfolio");
    await expect(page.getByText("Public pages need an account")).toBeVisible();
    await page.getByRole("button", { name: "Add item" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill("Robotics club lead");
    await dialog.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("list", { name: "Portfolio items" })).toContainText("Robotics club lead");

    await page.goto("/groups");
    await expect(page.getByText("Study groups need an account")).toBeVisible();

    await page.goto("/p/demo-student");
    await expect(page.getByRole("heading", { name: "Portfolio not found" })).toBeVisible();
  });

  test("Canvas import adds reviewed assignments as tasks", async ({ page }) => {
    await demo(page);
    const due = new Date(Date.now() + 5 * 86_400_000).toISOString();
    await page.route("**/api/integrations/import", (route) =>
      route.fulfill({ json: { items: [{ externalId: "canvas:42", courseExternalId: "canvas:1", courseName: "Classical Mechanics", title: "Problem set 6", dueAt: due, points: 10, url: "https://canvas.example.edu/courses/1/assignments/42" }] } }),
    );
    await page.goto("/integrations");
    await page.getByLabel("Canvas address").fill("https://canvas.example.edu");
    await page.getByLabel("Access token").fill("test-token-123");
    await page.getByRole("button", { name: "Load assignments" }).click();
    await expect(page.getByRole("region", { name: "Assignments found" })).toContainText("Problem set 6");
    await page.getByRole("button", { name: "Add 1 as task" }).click();
    await page.goto("/tasks");
    await expect(page.getByText("Problem set 6").first()).toBeVisible();
  });
});
