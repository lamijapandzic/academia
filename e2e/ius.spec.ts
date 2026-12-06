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
    await sheet.getByRole("button", { name: "Edit" }).click();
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

  test("adding a course from the catalog sets up sections, staff, topics and formulas", async ({ page }) => {
    await page.goto("/local?mode=demo");
    await page.goto("/settings?tab=academic");
    await page.getByRole("combobox", { name: "University" }).click();
    await page.getByRole("option", { name: /International University of Sarajevo/ }).click();
    await expect(page.getByRole("combobox", { name: "University" })).toContainText("International University of Sarajevo");

    await page.goto("/courses/catalog");
    await page.getByRole("tab", { name: "All courses" }).click();
    await page.getByRole("textbox", { name: "Search the catalog" }).fill("MATH101");
    await page.getByRole("button", { name: /Review and add MATH101/ }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("combobox", { name: "Lecture" }).click();
    await page.getByRole("option", { name: /Section 2 — Mon 09:00–11:50/ }).click();
    await expect(sheet.getByText(/Teaching staff — Leila Miller/)).toBeVisible();
    await expect(sheet.getByText(/Formula sheet — \d+ standard formulas \(Calculus\)/)).toBeVisible();
    await sheet.getByRole("button", { name: "Add MATH101" }).click();
    await expect(sheet).toBeHidden();

    await page.goto("/courses");
    await page.getByRole("link", { name: /Calculus I(?!I)/ }).first().click();
    await page.getByRole("tab", { name: "Schedule" }).click();
    await expect(page.getByText("09:00").first()).toBeVisible();
    await page.getByRole("tab", { name: "People" }).click();
    await expect(page.getByText("Leila Miller")).toBeVisible();
    await page.getByRole("tab", { name: "Formulas" }).click();
    await expect(page.getByText("Chain rule").first()).toBeVisible();
    await page.getByRole("tab", { name: "Knowledge Map" }).click();
    await expect(page.getByText(/Limits: The Idea of Limits/).first()).toBeVisible();
  });

  test("an existing course is filled in from its syllabus without duplicates", async ({ page }) => {
    await page.goto("/local?mode=demo");
    await page.goto("/settings?tab=academic");
    await page.getByRole("combobox", { name: "University" }).click();
    await page.getByRole("option", { name: /International University of Sarajevo/ }).click();
    await expect(page.getByRole("combobox", { name: "University" })).toContainText("International University of Sarajevo");

    // Simulate a course added before one-click setup: grading plan only.
    await page.goto("/courses/catalog");
    await page.getByRole("tab", { name: "All courses" }).click();
    await page.getByRole("textbox", { name: "Search the catalog" }).fill("MATH101");
    await page.getByRole("button", { name: /Review and add MATH101/ }).click();
    const sheet = page.getByRole("dialog");
    for (const label of [/^Timetable/, /^Teaching staff/, /^Weekly topics/, /^Formula sheet/]) await sheet.getByLabel(label).click();
    await sheet.getByRole("button", { name: "Add MATH101" }).click();
    await expect(sheet).toBeHidden();

    await page.goto("/courses");
    await page.getByRole("link", { name: /Calculus I(?!I)/ }).first().click();
    await page.getByRole("button", { name: "Fill in from syllabus" }).click();
    const fill = page.getByRole("dialog");
    await expect(fill.getByText(/Teaching staff — Leila Miller/)).toBeVisible();
    await fill.getByRole("button", { name: "Fill in" }).click();
    await expect(fill).toBeHidden();
    await expect(page.getByRole("button", { name: "Fill in from syllabus" })).toHaveCount(0);

    await page.getByRole("tab", { name: "People" }).click();
    await expect(page.getByText("Leila Miller")).toHaveCount(1);
    await page.getByRole("tab", { name: "Formulas" }).click();
    await expect(page.getByText("Chain rule").first()).toBeVisible();
    await page.getByRole("tab", { name: "Schedule" }).click();
    await expect(page.getByText("09:00").first()).toBeVisible();
  });
});
