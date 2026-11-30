import { expect, test, type Page } from "@playwright/test";

const COURSE = "/courses/d0000000-0000-4000-8000-0000000000c1";

async function demo(page: Page) {
  await page.goto("/local?mode=demo");
  await expect(page).toHaveURL(/\/overview/);
}

/** The test server has no Anthropic key; these tests stub the AI routes in the browser. */
async function stubAi(page: Page) {
  await page.route("**/api/ai/status", (r) => r.fulfill({ json: { configured: true, model: "claude-opus-5-5", requiresAccount: false } }));
}

test.describe("Phase 4", () => {
  test.skip(({ isMobile }) => isMobile, "Covered on desktop.");

  test("without a server key, AI features say so and send nothing", async ({ page }) => {
    let called = false;
    page.on("request", (r) => {
      if (r.url().includes("/api/ai/chat") || r.url().includes("/api/ai/extract")) called = true;
    });
    await demo(page);
    await page.goto(`${COURSE}?tab=tutor`);
    await expect(page.getByText("AI isn't set up on this server")).toBeVisible();
    await page.goto("/study-studio");
    await expect(page.getByRole("heading", { name: "Study Studio" })).toBeVisible();
    expect(called).toBe(false);
  });

  test("tutor: grounded streamed answer with a working citation, saved to the conversation", async ({ page }) => {
    await stubAi(page);
    let sent: { mode: string; sources: { n: number; title: string }[] } | null = null;
    await page.route("**/api/ai/chat", async (r) => {
      sent = r.request().postDataJSON() as typeof sent;
      const body = [
        { type: "text", text: "Momentum is conserved because the forces are equal and opposite " },
        { type: "text", text: "[1]. Also $p = mv$." },
        { type: "done", model: "claude-opus-5-5", usage: { input_tokens: 900, output_tokens: 40 } },
      ]
        .map((e) => `data: ${JSON.stringify(e)}\n\n`)
        .join("");
      await r.fulfill({ status: 200, headers: { "Content-Type": "text/event-stream" }, body });
    });
    await demo(page);
    await page.goto(`${COURSE}?tab=tutor`);
    await page.getByLabel("Hint mode").click();
    await page.getByLabel("Your question").fill("Why does Newton's third law conserve momentum?");
    await page.getByRole("button", { name: "Send" }).click();
    const chat = page.getByRole("region", { name: "Chat" });
    await expect(chat).toContainText("Momentum is conserved");
    await expect(chat.getByRole("list", { name: "Sources cited" })).toContainText("Newton's laws");
    expect(sent!.mode).toBe("hint");
    expect(sent!.sources.length).toBeGreaterThan(0);

    await page.reload();
    await expect(page.getByRole("complementary", { name: "Conversations" })).toContainText("Why does Newton's third law");
    await page.getByRole("complementary", { name: "Conversations" }).getByRole("button", { name: /^Why does Newton/ }).click();
    await expect(chat.getByRole("button", { name: /Source 1: Newton's laws/ })).toBeVisible();
  });

  test("syllabus import: review the AI proposal, then create the course", async ({ page }) => {
    await stubAi(page);
    await page.route("**/api/ai/extract", (r) =>
      r.fulfill({
        json: {
          model: "claude-opus-5-5",
          usage: { input_tokens: 2000, output_tokens: 500 },
          data: {
            course: { name: "Thermodynamics", code: "PHY 230", credits: 5, credit_unit: "ECTS", description: null, learning_objectives: ["Apply the first law"], prerequisites: [], textbooks: [] },
            instructors: [{ name: "Dr. Example", role: "lecturer", office: null, office_hours: null }],
            assessments: [
              { name: "Final exam", kind: "exam", weight_percent: 50, count: 1, due_date: null, min_required_percent: null },
              { name: "Problem sets", kind: "assignment", weight_percent: 30, count: 3, due_date: null, min_required_percent: null },
            ],
            pass_percent: 50,
            sessions: [{ course_hint: "PHY 230", kind: "lecture", weekday: 3, start_time: "14:00", end_time: "15:30", location: "B2" }],
            topics: [{ week: 1, title: "Temperature and heat" }],
            notes: ["Midterm weight not stated."],
          },
        },
      }),
    );
    await demo(page);
    await page.goto("/courses");
    await page.getByRole("button", { name: /Import with AI/ }).click();
    await page.getByRole("menuitem", { name: /From a syllabus/ }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/paste the syllabus text/).fill("PHY 230 Thermodynamics … Final 50%, problem sets 30% …");
    await dialog.getByRole("button", { name: "Read syllabus" }).click();
    await expect(dialog.getByLabel("Course name")).toHaveValue("Thermodynamics");
    await expect(dialog.getByRole("list", { name: "Things to check" })).toContainText("80%, not 100%");
    await dialog.getByLabel("Assessment 2 weight").fill("50");
    await expect(dialog.getByRole("button", { name: "Create course" })).toBeDisabled();
    await dialog.getByLabel(/I've checked the items above/).click();
    await dialog.getByRole("button", { name: "Create course" }).click();
    await expect(page).toHaveURL(/tab=grades/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Thermodynamics");
    await expect(page.getByText("Problem set 3").first()).toBeVisible();
  });
});
