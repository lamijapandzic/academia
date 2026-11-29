import { expect, test } from "@playwright/test";

test.describe("IUS integration", () => {
  test.skip(({ isMobile }) => isMobile, "Covered on desktop.");

  test("choose IUS, add a course from the catalog and see it on Academic Progress", async ({ page }) => {
    await page.goto("/local?mode=demo");
    await expect(page).toHaveURL(/\/overview/);

    await page.goto("/settings?tab=academic");
    await page.getByRole("combobox", { name: "University" }).click();
    await page.getByRole("option", { name: /International University of Sarajevo/ }).click();
    await expect(page.getByRole("combobox", { name: "University" })).toContainText("International University of Sarajevo");

    await page.goto("/courses/catalog");
    await page.getByRole("tab", { name: "All courses" }).click();
    await page.getByRole("textbox", { name: "Search the catalog" }).fill("ELIT100");
    await page.getByRole("button", { name: /Review and add ELIT100/ }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByLabel("Component 4 name")).toHaveValue("Quizzes");
    await expect(sheet.getByLabel("Component 4 number of items")).toHaveValue("3");
    await sheet.getByRole("button", { name: "Add ELIT100" }).click();
    await expect(sheet).toBeHidden();

    await page.goto("/courses");
    await page.getByRole("link", { name: /Academic English and Effective Communication/ }).first().click();
    await page.getByRole("tab", { name: "Grades" }).click();
    await expect(page.getByRole("heading", { name: "IUS record" })).toBeVisible();
    await expect(page.getByText("Quiz 3").first()).toBeVisible();

    await page.goto("/progress");
    await expect(page.getByRole("heading", { name: /Academic Progress/i }).first()).toBeVisible();
    await expect(page.getByText(/not affiliated/i).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Assumptions — not confirmed by IUS" })).toBeVisible();
    await expect(page.getByText("N/A is counted as 0.0 grade points")).toBeVisible();
  });
});
