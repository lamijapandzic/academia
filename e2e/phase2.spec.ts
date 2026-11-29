import { expect, test, type Page } from "@playwright/test";

async function demo(page: Page) {
  await page.goto("/local?mode=demo");
  await expect(page).toHaveURL(/\/overview/);
}

test.describe("Phase 2", () => {
  test.skip(({ isMobile }) => isMobile, "Covered on desktop; mobile layout is checked by the smoke and a11y suites.");

  test("grade intelligence: required score, inline entry and persistence", async ({ page }) => {
    await demo(page);
    await page.goto("/courses/d0000000-0000-4000-8000-0000000000c1?tab=grades");
    await expect(page.getByText("79.38%").first()).toBeVisible();
    await expect(page.getByText("38.3%").first()).toBeVisible();

    await page.getByLabel(/Score for Final exam/).fill("85%");
    await page.getByLabel(/Score for Final exam/).press("Enter");
    // 38.25 + 0.4 × 85 = 72.25
    const summary = page.getByRole("region", { name: "Grade summary" });
    await expect(summary).toContainText("Final grade");
    await expect(summary).toContainText("72.3%");
    await page.reload();
    await expect(page.getByRole("region", { name: "Grade summary" })).toContainText("72.3%");
  });

  test("simulator never changes recorded grades", async ({ page }) => {
    await demo(page);
    await page.goto("/courses/d0000000-0000-4000-8000-0000000000c1?tab=grades");
    await page.getByRole("button", { name: "Best case · 100%" }).click();
    await expect(page.getByText("78.3%").first()).toBeVisible();
    const summary = page.getByRole("region", { name: "Grade summary" });
    await expect(summary).toContainText("Current average");
    await expect(summary).toContainText("63.8%");
  });

  test("tasks: quick capture, complete and board", async ({ page }) => {
    await demo(page);
    await page.goto("/tasks");
    await page.getByLabel("Quick capture a task").fill("Write lab report !high #lab tomorrow");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const row = page.getByRole("listitem").filter({ hasText: "Write lab report" });
    await expect(row).toContainText("Due tomorrow");
    await expect(row).toContainText("#lab");
    await row.getByRole("checkbox").click();
    await expect(page.getByRole("listitem").filter({ hasText: "Write lab report" })).toHaveCount(0);
    await page.getByRole("radio", { name: "Board" }).click();
    await expect(page.getByRole("region", { name: "Completed" })).toContainText("Write lab report");
  });

  test("calendar: create an event and export ICS", async ({ page }) => {
    await demo(page);
    await page.goto("/calendar?view=agenda");
    await page.getByRole("button", { name: "New event" }).click();
    await page.getByLabel("Title").fill("Office visit");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("button", { name: /Office visit/ }).first()).toBeVisible();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "More calendar actions" }).click();
    await page.getByRole("menuitem", { name: "Export as .ics" }).click();
    expect((await download).suggestedFilename()).toMatch(/\.ics$/);
  });

  test("calendar: import an ICS file after review", async ({ page }) => {
    await demo(page);
    await page.goto("/calendar?view=agenda");
    await page.getByRole("button", { name: "More calendar actions" }).click();
    await page.getByRole("menuitem", { name: "Import .ics file…" }).click();
    const today = new Date();
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 2);
    const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    await page.getByLabel("Calendar file", { exact: true }).setInputFiles({
      name: "uni.ics",
      mimeType: "text/calendar",
      buffer: Buffer.from(`BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:e2e-1\r\nSUMMARY:Imported seminar\r\nDTSTART;VALUE=DATE:${ymd}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`),
    });
    await expect(page.getByText("Imported seminar")).toBeVisible();
    await page.getByRole("button", { name: "Import 1 event" }).click();
    await expect(page.getByRole("button", { name: /Imported seminar/ })).toBeVisible();
  });

  test("attendance and goals", async ({ page }) => {
    await demo(page);
    await page.goto("/courses/d0000000-0000-4000-8000-0000000000c2?tab=attendance");
    const first = page.getByRole("radiogroup", { name: /Attendance on/ }).first();
    await first.getByRole("radio", { name: "Absent" }).click();
    await expect(first.getByRole("radio", { name: "Absent" })).toHaveAttribute("aria-checked", "true");

    await page.goto("/goals");
    await page.getByRole("button", { name: "New goal" }).click();
    await page.getByLabel("Title").fill("Pass every course");
    await page.getByRole("button", { name: "Create goal" }).click();
    await expect(page.getByText("Pass every course")).toBeVisible();
  });

  test("dashboard shows deadlines and exams from real data", async ({ page }) => {
    await demo(page);
    await expect(page.getByRole("region", { name: "Deadlines" })).toContainText("Calculus homework 5");
    await expect(page.getByRole("region", { name: "Upcoming exams" })).toContainText("Final exam");
    await expect(page.getByRole("region", { name: "Today's focus" })).toContainText("79.4%");
  });
});
