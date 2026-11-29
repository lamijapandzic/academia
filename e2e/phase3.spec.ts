import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

async function demo(page: Page) {
  await page.goto("/local?mode=demo");
  await expect(page).toHaveURL(/\/overview/);
}

test.describe("Phase 3", () => {
  test.skip(({ isMobile }) => isMobile, "Covered on desktop.");

  test("notes: template, slash command, equation, [[link]], autosave and history", async ({ page }) => {
    await demo(page);
    await page.goto("/notes");
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByLabel("Title").fill("Momentum");
    await page.getByRole("radio", { name: /Cornell notes/ }).click();
    await page.getByRole("button", { name: "Create note" }).click();
    await expect(page).toHaveURL(/\/notes\/.+/);
    const editor = page.locator(".note-prose");
    await expect(editor).toContainText("Cues and questions");

    await editor.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/h2");
    await expect(page.getByRole("listbox", { name: "Insert block" })).toBeVisible();
    await page.keyboard.press("Enter");
    await page.keyboard.type("Conservation");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Builds on [[Newton's laws]].");
    await page.getByRole("button", { name: "Equation" }).click();
    await page.getByLabel("LaTeX").fill("p = m v");
    await page.getByRole("button", { name: "Save equation" }).click();
    await expect(page.getByRole("status")).toHaveText(/Saved/);

    await page.reload();
    await expect(editor).toContainText("Conservation");
    await expect(editor.locator(".katex")).toHaveCount(1);
    await expect(page.getByRole("complementary", { name: "Note details" })).toContainText("Links to (1)");

    // Backlink appears on the target note.
    await page.goto("/notes");
    await page.getByRole("link", { name: /^Newton's laws/ }).click();
    await expect(page.getByRole("complementary", { name: "Note details" }).getByRole("link", { name: "Momentum" })).toBeVisible();

    await page.getByRole("button", { name: "History" }).click();
    await expect(page.getByRole("dialog")).toContainText("Version history");
  });

  test("library: upload a PDF, search its text and view it", async ({ page }) => {
    await demo(page);
    await page.goto("/library");
    await page.getByLabel("Upload documents").setInputFiles(path.join(__dirname, "fixtures", "lecture-hooke.pdf"));
    await expect(page.getByRole("region", { name: "Upload progress" })).toContainText("Ready", { timeout: 20_000 });
    await page.getByRole("textbox", { name: "Search documents" }).fill("equals");
    await expect(page.getByRole("list", { name: "Documents" })).toContainText("Hooke law states F equals k x");
    await page.getByRole("link", { name: "Lecture hooke" }).click();
    await expect(page.getByRole("img", { name: "Page 1" })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("1 page", { exact: true })).toBeVisible();
  });

  test("formulas: add with live preview and variables, then find it from the palette", async ({ page }) => {
    await demo(page);
    await page.goto("/formulas");
    await page.getByRole("button", { name: "New formula" }).click();
    await page.getByLabel("Name").fill("Hooke's law");
    await page.getByLabel("Formula (LaTeX)").fill("F = -k x");
    await expect(page.getByRole("dialog").locator(".katex")).toBeVisible();
    await page.getByRole("button", { name: "Fill from formula" }).click();
    await page.getByLabel("Variable 1 meaning").fill("restoring force");
    await page.getByLabel("Variable 1 unit").fill("N");
    await page.getByRole("button", { name: "Add formula" }).click();
    await expect(page.getByRole("listitem").filter({ hasText: "Hooke's law" })).toContainText("restoring force");

    await page.keyboard.press("Control+k");
    await page.keyboard.type("restoring");
    await expect(page.getByRole("option", { name: /Hooke's law/ })).toBeVisible();
  });
});
