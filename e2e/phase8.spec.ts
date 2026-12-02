import { expect, test, type Page } from "@playwright/test";

async function demo(page: Page) {
  await page.goto("/local?mode=demo");
  await expect(page).toHaveURL(/\/overview/);
}

test.describe("Phase 8", () => {
  test.skip(({ isMobile }) => isMobile, "Covered on desktop.");

  test("security headers are sent", async ({ request }) => {
    const res = await request.get("/");
    const h = res.headers();
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"]).toContain("object-src 'none'");
    expect(h["permissions-policy"]).toContain("microphone=(self)");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("API routes reject cross-site requests", async ({ request }) => {
    const res = await request.post("/api/integrations/import", { data: { provider: "ics", url: "https://example.com/a.ics" }, headers: { origin: "https://evil.example" } });
    expect(res.status()).toBe(403);
  });

  test("service worker and offline page are public", async ({ request }) => {
    const sw = await request.get("/sw.js", { maxRedirects: 0 });
    expect(sw.status()).toBe(200);
    expect(sw.headers()["content-type"]).toContain("javascript");
    const offline = await request.get("/offline.html", { maxRedirects: 0 });
    expect(offline.status()).toBe(200);
  });

  test("interface language switches the navigation and page titles", async ({ page }) => {
    await demo(page);
    await page.goto("/settings?tab=academic");
    await page.getByLabel("Interface language").click();
    await page.getByRole("option", { name: "Bosanski (partial)" }).click();
    const nav = page.getByRole("navigation", { name: "Workspace" });
    await expect(nav.getByRole("link", { name: "Zadaci" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1, name: "Postavke" })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "bs");
    await page.goto("/overview");
    await expect(page.getByRole("heading", { level: 1, name: /^(Dobro jutro|Dobar dan|Dobro veče)/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "Rokovi" })).toBeVisible();
    await page.goto("/courses/d0000000-0000-4000-8000-0000000000c1");
    await expect(page.getByRole("tab", { name: "Raspored" })).toBeVisible();
    await page.goto("/settings?tab=academic");
    await page.getByLabel("Jezik interfejsa").click();
    await page.getByRole("option", { name: "Türkçe (partial)" }).click();
    await expect(nav.getByRole("link", { name: "Görevler" })).toBeVisible();
  });

  test("security activity explains that browser-only workspaces have no server log", async ({ page }) => {
    await demo(page);
    await page.goto("/settings?tab=account");
    await expect(page.getByText("Browser-only workspaces have no server-side activity log")).toBeVisible();
  });

  test("maths still renders after KaTeX became lazy", async ({ page }) => {
    await demo(page);
    await page.goto("/formulas");
    await expect(page.locator(".katex").first()).toBeVisible();
  });

  test("visited pages open offline; others show the offline page", async ({ page, context }) => {
    await demo(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("navigation", { name: "Workspace" })).toBeVisible();
    await page.goto("/finance").catch(() => undefined);
    await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
    await context.setOffline(false);
  });
});
