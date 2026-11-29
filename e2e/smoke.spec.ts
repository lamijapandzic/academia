import { expect, test, type Page } from "@playwright/test";

async function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
}

async function noHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test("landing page presents the product without invented claims", async ({ page }) => {
  const errors = await collectErrors(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your entire academic life.");
  await expect(page.getByRole("link", { name: "Explore the demo" }).first()).toBeVisible();
  await expect(page.getByText("Interface preview with sample data.")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/testimonial|trusted by|\d+,\d{3}\+ students/i);
  await noHorizontalOverflow(page);
  expect(errors).toEqual([]);
});

test("private routes redirect signed-out visitors to sign in", async ({ page }) => {
  await page.goto("/courses");
  await expect(page).toHaveURL(/\/login\?next=%2Fcourses/);
});

test("rendering a demo link does not switch workspaces", async ({ page, context }) => {
  await page.goto("/local?mode=empty");
  await page.goto("/onboarding");
  await page.waitForTimeout(500); // allow link prefetching to happen
  const cookie = (await context.cookies()).find((c) => c.name === "academia_local");
  expect(cookie?.value).toBe("empty");
});

test("demo workspace: dashboard, courses, course workspace and palette", async ({ page, isMobile }) => {
  const errors = await collectErrors(page);
  await page.goto("/local?mode=demo");
  await expect(page).toHaveURL(/\/overview/);
  await expect(page.getByText("Demo workspace").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Next class" })).toBeVisible();
  await noHorizontalOverflow(page);

  await page.goto("/courses");
  await expect(page.getByRole("link", { name: /Classical Mechanics/ })).toBeVisible();
  await page.getByRole("link", { name: /Classical Mechanics/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Classical Mechanics" })).toBeVisible();
  await page.getByRole("tab", { name: "People" }).click();
  await expect(page.getByText("Sample Professor")).toBeVisible();
  await noHorizontalOverflow(page);

  if (!isMobile) {
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByPlaceholder("Search notes, documents, formulas, courses and actions…").fill("calculus");
    await expect(page.getByRole("option", { name: /^Calculus II/ })).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Calculus II" })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("local workspace: onboarding creates a semester and courses that persist", async ({ page }) => {
  await page.goto("/local?mode=empty");
  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel("Full name").fill("Test Student");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your current semester" })).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Course 1 name").fill("Thermodynamics");
  await page.getByRole("button", { name: "Open my workspace" }).click();
  await expect(page).toHaveURL(/\/overview/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Test");

  await page.reload();
  await page.goto("/courses");
  await expect(page.getByRole("link", { name: /Thermodynamics/ })).toBeVisible();
});
