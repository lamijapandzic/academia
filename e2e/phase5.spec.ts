import { expect, test, type Page } from "@playwright/test";

async function demo(page: Page) {
  await page.goto("/local?mode=demo");
  await expect(page).toHaveURL(/\/overview/);
}

test.describe("Phase 5", () => {
  test.skip(({ isMobile }) => isMobile, "Covered on desktop.");

  test("flashcards: cloze card creates one card per deletion; keyboard review reschedules and persists", async ({ page }) => {
    await demo(page);
    await page.goto("/flashcards");
    await page.getByRole("link", { name: "Mechanics essentials" }).click();
    await page.getByRole("button", { name: "Add card" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Text \(2 cloze cards\)|Front/).fill("{{c1::Impulse}} equals the change in {{c2::momentum}}.");
    await expect(dialog.getByText("Text (2 cloze cards)")).toBeVisible();
    await dialog.getByLabel("Add another after saving").click();
    await dialog.getByRole("button", { name: "Add" }).click();
    await expect(page.getByRole("list", { name: "Cards" })).toContainText("[…] equals the change in momentum.");
    await expect(page.getByRole("list", { name: "Cards" })).toContainText("Impulse equals the change in […].");

    await page.getByRole("link", { name: /^Study \(/ }).click();
    await expect(page.getByText(/0 reviewed · \d+ left/)).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.getByRole("group", { name: "How well did you remember?" })).toBeVisible();
    await page.keyboard.press("3");
    await expect(page.getByText(/1 reviewed/)).toBeVisible();
    await page.reload();
    // The reviewed card is no longer due now.
    await expect(page.getByText(/0 reviewed · \d+ left/)).toBeVisible();
  });

  test("flashcards: import CSV and export for Anki", async ({ page }) => {
    await demo(page);
    await page.goto("/flashcards/d0000000-0000-4000-8000-830000000001");
    await page.getByLabel("Import cards file").setInputFiles({ name: "cards.csv", mimeType: "text/csv", buffer: Buffer.from('front,back\n"Speed of light, c?",3.00e8 m/s\nPlanck constant?,6.626e-34 J·s\n') });
    await expect(page.getByText(/Imported 2 cards from CSV/)).toBeVisible();
    await expect(page.getByRole("list", { name: "Cards" })).toContainText("Speed of light, c?");
    await page.getByRole("button", { name: "More deck actions" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("menuitem", { name: "Export for Anki" }).click();
    expect((await download).suggestedFilename()).toBe("Mechanics essentials.txt");
  });

  test("practice: instant feedback, results with concept breakdown, log a mistake", async ({ page }) => {
    await demo(page);
    await page.goto("/practice");
    await page.getByRole("link", { name: "Mechanics quick check" }).click();
    await page.getByRole("button", { name: "Practise" }).click();
    await expect(page).toHaveURL(/practice\/attempts\//);
    await page.getByRole("radio", { name: "0.2 m/s²" }).check();
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Not quite" })).toContainText("The correct answer is “5 m/s²”");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByLabel("Your answer").fill("9.05");
    await page.getByRole("button", { name: "Check answer" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Correct" })).toBeVisible();
    await page.getByRole("button", { name: "Finish" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Finish" }).click();
    const score = page.getByRole("region", { name: "Score" });
    await expect(score).toContainText("2 / 8 points");
    await expect(score.getByRole("list", { name: "By concept" })).toContainText("Work and energy");

    await page.getByRole("button", { name: "Add to mistake journal" }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "Log mistake" }).click();
    await expect(page.getByText("In your mistake journal").first()).toBeVisible();
    await page.goto("/mistakes");
    await expect(page.getByRole("list", { name: "Mistakes" })).toContainText("A net force of 10 N");
  });

  test("mock exam shows a timer and grades on submit", async ({ page }) => {
    await demo(page);
    await page.goto("/practice/d0000000-0000-4000-8000-860000000001");
    await page.getByRole("button", { name: "Mock exam" }).click();
    await expect(page.getByRole("timer", { name: "Time remaining" })).toContainText(/1[45]:\d\d/);
    await expect(page.getByRole("button", { name: "Check answer" })).toHaveCount(0);
    await page.getByRole("button", { name: "Submit exam" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Submit" }).click();
    await expect(page.getByRole("region", { name: "Score" })).toContainText("Mock exam result");
  });

  test("knowledge map: prerequisites, cycle prevention and evidence", async ({ page }) => {
    await demo(page);
    await page.goto("/knowledge-map");
    await page.getByRole("button", { name: /^Newton's laws/ }).click();
    const panel = page.getByRole("complementary", { name: "Concept details" });
    await expect(panel).toContainText("Builds on");
    await expect(panel).toContainText(/flashcard/);
    await page.getByRole("button", { name: /^Kinematics/ }).click();
    await panel.getByRole("combobox", { name: "Add a prerequisite to Kinematics" }).click();
    await page.getByRole("option", { name: "Momentum" }).click();
    await expect(page.getByText("That would make a loop of prerequisites.")).toBeVisible();
  });
});
