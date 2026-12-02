import { expect, test } from "@playwright/test";

const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
};
const ics = (title: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:feed-1@example.com\r\nDTSTART;VALUE=DATE:${day(2)}\r\nDTEND;VALUE=DATE:${day(3)}\r\nSUMMARY:${title}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`;

test.describe("Calendar subscriptions", () => {
  test.skip(({ isMobile }) => isMobile, "Covered on desktop.");

  test("subscribing adds feed events and a refresh replaces them", async ({ page }) => {
    let title = "Senate meeting";
    await page.route("**/api/integrations/import", (route) => route.fulfill({ json: { ics: ics(title) } }));
    await page.goto("/local?mode=demo");
    await page.goto("/integrations");
    await page.getByRole("tab", { name: "Calendar feeds" }).click();
    await page.getByLabel("Name").fill("University calendar");
    await page.getByLabel("Feed URL").fill("webcal://calendar.example.com/feed.ics");
    await page.getByRole("button", { name: "Subscribe" }).click();
    const list = page.getByRole("list", { name: "Subscribed calendars" });
    await expect(list).toContainText("1 events");

    await page.goto("/calendar?view=agenda");
    await expect(page.getByRole("button", { name: /Senate meeting/ }).first()).toBeVisible();

    title = "Rector's reception";
    await page.goto("/integrations");
    await page.getByRole("tab", { name: "Calendar feeds" }).click();
    await page.getByRole("button", { name: "Refresh" }).click();
    await expect(page.getByText("University calendar: 1 event")).toBeVisible();
    await page.goto("/calendar?view=agenda");
    await expect(page.getByRole("button", { name: /Rector's reception/ }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Senate meeting/ })).toHaveCount(0);
  });
});
