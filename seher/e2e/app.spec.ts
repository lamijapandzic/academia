import { expect, test } from "@playwright/test";
import { izbih2026, mockVakat, seed } from "./helpers";

test("onboarding: language, city search, name → home with the next prayer", async ({ page }) => {
  await mockVakat(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Dobro došli u Seher" })).toBeVisible();
  await page.getByRole("button", { name: "Nastavi" }).click();
  await page.getByPlaceholder("Pretraži grad").fill("tuz");
  await page.getByRole("option", { name: /Tuzla/ }).click();
  await page.getByRole("button", { name: "Nastavi" }).click();
  await page.getByPlaceholder("Vaše ime").fill("Amra");
  await page.getByRole("button", { name: "Počni" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Amra");
  await expect(page.getByText("Sljedeći vakat")).toBeVisible();
  await expect(page.getByRole("link", { name: /Tuzla/ })).toBeVisible();
});

test("the vaktija shows the official IZ BiH times and its source", async ({ page }) => {
  await seed(page);
  await page.goto("/prayer");
  await expect(page.getByRole("complementary", { name: "Službena vaktija" })).toContainText("vaktija.ba");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sarajevo" }).format(new Date());
  const dhuhr = izbih2026[`2026-${today.slice(5)}`][2];
  await expect(page.getByRole("listitem").filter({ hasText: "Podne" })).toContainText(dhuhr);
  // Works offline afterwards: the table is kept on the device.
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Službeno/ })).toBeVisible();
});

test("Istanbul uses Diyanet's official times", async ({ page }) => {
  await seed(page, { cityId: "istanbul", lang: "tr" });
  await page.goto("/prayer");
  await expect(page.getByRole("complementary", { name: "Resmî namaz vakitleri" })).toContainText("diyanet");
});

test("without the official table the vaktija says it is an estimate", async ({ page }) => {
  await mockVakat(page, 503);
  await page.addInitScript(() => localStorage.setItem("seher.prefs.v1", JSON.stringify({ lang: "bs", cityId: "sarajevo", name: "", theme: "light", onboarded: true })));
  await page.goto("/prayer");
  await expect(page.getByRole("complementary", { name: "Službena vaktija još nije učitana" })).toBeVisible();
});

test("switching to Turkish changes the whole interface", async ({ page }) => {
  await seed(page);
  await page.goto("/settings");
  await page.getByRole("radio", { name: "Türkçe" }).click();
  await expect(page.getByRole("heading", { name: "Ayarlar" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
});

test("an event page shows evidence, status labels and estimated dates", async ({ page }) => {
  await seed(page);
  await page.goto("/calendar/raghaib");
  await expect(page.getByRole("heading", { name: "Lejletul-regaib", level: 1 })).toBeVisible();
  await expect(page.getByText("Čeka stručnu provjeru").first()).toBeVisible();
  await expect(page.getByText("Procjena").first()).toBeVisible();
  // Push is not configured in this build: the reminder card says so.
  await expect(page.getByText(/Server za obavještenja nije podešen|Obavještenja rade samo/)).toBeVisible();
});

test("dua library: category filter and diacritic-insensitive search", async ({ page }) => {
  await seed(page);
  await page.goto("/duas?c=parents");
  await expect(page.getByRole("button", { name: "Dove za roditelje", pressed: true })).toBeVisible();
  await page.getByRole("button", { name: "Sve", exact: true }).click();
  await page.getByRole("searchbox").fill("buducem");
  await expect(page.getByText(/Prikazano: [1-9]/)).toBeVisible();
  await page.getByRole("searchbox").fill("qqqqq");
  await expect(page.getByText("Nema dova za ovaj upit.")).toBeVisible();
});

test("tesbih counts to the target and remembers the count", async ({ page }) => {
  await seed(page);
  await page.goto("/tasbih");
  const counter = page.getByRole("button", { name: /Dodaj jedan/ });
  for (let i = 0; i < 33; i++) await counter.click();
  await expect(page.getByText("Cilj je dostignut")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: /Dodaj jedan, trenutno 33/ })).toBeVisible();
  await counter.click();
  await expect(page.getByText("Krugova: 1")).toBeVisible();
});

test("library duas are arranged by occasion and open in the tesbih", async ({ page }) => {
  await seed(page);
  await page.goto("/duas?c=travel");
  await expect(page.getByRole("button", { name: "Putovanje", pressed: true })).toBeVisible();
  await expect(page.getByText("Muslim, 1342")).toBeVisible();
  await page.goto("/tasbih?dua=tahlil-100&target=100");
  await expect(page.getByText(/vahdehu la šerike leh/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Dodaj jedan, trenutno 0/ })).toBeVisible();
});

test("guided zikr after prayer counts each 33 and moves on", async ({ page }) => {
  await seed(page);
  await page.goto("/tasbih");
  await page.getByRole("link", { name: /Vođeni zikr poslije namaza/ }).click();
  await expect(page.getByRole("heading", { name: "Zikr poslije namaza" })).toBeVisible();
  await expect(page.getByText("Korak 1 od 12")).toBeVisible();
  await page.getByRole("button", { name: /Subhanallah ×33/ }).click();
  await expect(page.getByText("Ja Rabbi zel-dželali subhanallah.")).toBeVisible();
  const counter = page.getByRole("button", { name: /^Dodaj jedan, \d+\s*\/ 33$/ });
  for (let i = 0; i < 33; i++) await counter.click();
  await expect(page.getByText("Korak 8 od 12")).toBeVisible();
  await expect(page.getByText("Subhanel-baki", { exact: false })).toBeVisible();
  await page.getByRole("checkbox", { name: /El-Felek i En-Nas/ }).check();
  await expect(page.getByText("Korak 1 od 14")).toBeVisible();
});

test("worship tracker keeps today's prayers on the device", async ({ page }) => {
  await seed(page);
  await page.goto("/tracker");
  for (const p of ["Zora", "Podne", "Ikindija", "Akšam", "Jacija"]) await page.getByRole("button", { name: p, exact: true }).click();
  await expect(page.getByText("1 d.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Jacija", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("Ramadan centre shows a full, labelled timetable", async ({ page }) => {
  await seed(page, { cityId: "istanbul", lang: "tr" });
  await page.goto("/ramadan");
  const rows = page.locator("tbody tr");
  await expect(rows.first()).toBeVisible();
  expect([29, 30]).toContain(await rows.count());
  await expect(page.getByText("Tahmini").first()).toBeVisible();
});

test("notification settings are honest when the server is not configured", async ({ page }) => {
  await seed(page);
  await page.goto("/settings/notifications");
  await expect(page.getByText(/nije podešen|ne podržava|Obavještenja rade samo/)).toBeVisible();
  await expect(page.getByRole("switch").first()).toBeDisabled();
});

test("admin panel says it is unavailable without a database", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByText(/Uredništvo nije dostupno/)).toBeVisible();
});

test.describe("offline", () => {
  test.use({ serviceWorkers: "allow" });
  test("works offline after the first visit", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium");
    test.setTimeout(90_000);
    await seed(page);
    await page.goto("/");
    // Poll from Node: waitForFunction would treat the returned promise as truthy.
    const cached = () =>
      page.evaluate(async () => {
        const key = (await caches.keys()).find((k) => k.startsWith("seher-"));
        return key ? (await (await caches.open(key)).keys()).length : 0;
      });
    const { pages } = (await (await page.request.get("/offline.json")).json()) as { pages: string[] };
    let last = -1;
    await expect
      .poll(async () => {
        const n = await cached();
        const settled = n > pages.length && n === last;
        last = n;
        return settled;
      }, { timeout: 60_000, intervals: [1000] })
      .toBe(true);
    await context.setOffline(true);
    await page.goto("/calendar/ashura");
    await expect(page.getByRole("heading", { name: "Ašura", level: 1 })).toBeVisible();
    await page.goto("/ramadan");
    await expect(page.getByRole("heading", { name: "Ramazan", level: 1 })).toBeVisible();
  });
});
