import { expect, test } from "@playwright/test";

test.describe("Export and restore", () => {
  test.skip(({ isMobile }) => isMobile, "Covered on desktop.");

  test.setTimeout(90_000);

  test("a demo export restores into an empty workspace with its links intact", async ({ page, browser }) => {
    await page.goto("/local?mode=demo");
    await expect(page).toHaveURL(/\/overview/);
    await page.goto("/settings?tab=data");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export my data" }).click()]);
    const file = await download.path();

    const fresh = await (await browser.newContext()).newPage();
    await fresh.goto("/local?mode=empty");
    await fresh.waitForURL(/\/onboarding/);
    await fresh.getByText("Moving from another workspace? Restore an export instead").click();
    await fresh.getByLabel("Export file to restore").setInputFiles(file);
    const preview = fresh.getByRole("region", { name: "Restore preview" });
    await expect(preview).toContainText("courses");
    await preview.getByRole("button", { name: /^Add \d+ records$/ }).click();
    await fresh.waitForURL(/\/overview/, { timeout: 30_000 });

    await fresh.goto("/courses");
    await expect(fresh.getByRole("link", { name: /Classical Mechanics/ }).first()).toBeVisible();
    await fresh.goto("/formulas");
    await expect(fresh.getByText("Newton's second law").first()).toBeVisible();
    await fresh.goto("/flashcards");
    await expect(fresh.getByText(/Mechanics/).first()).toBeVisible();
  });
});
