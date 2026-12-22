import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { CITIES } from "../src/lib/domain/cities";
import { parseDiyanetPage, parseVaktijaYear, type OfficialDays } from "../src/lib/domain/official-times";

const fixtures = path.resolve(process.cwd(), "test/fixtures");
const izbih2026 = parseVaktijaYear(JSON.parse(readFileSync(path.join(fixtures, "vaktija-ba-77-2026.json"), "utf8"))).days;
const diyanet = parseDiyanetPage(readFileSync(path.join(fixtures, "diyanet-9541.html"), "utf8"));

/** The IZ BiH takvim repeats every year: the 2026 fixture, re-dated to this and next year. */
function izbihFor(year: number): OfficialDays {
  const out: OfficialDays = {};
  for (const y of [year, year + 1]) {
    for (const [d, t] of Object.entries(izbih2026)) out[`${y}${d.slice(4)}`] = t;
    if ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) out[`${y}-02-29`] = izbih2026["2026-02-28"];
  }
  return out;
}

/** Serves /api/vakat from fixtures so tests never depend on vaktija.ba or Diyanet being up. */
export async function mockVakat(page: Page, status = 200) {
  await page.route("**/api/vakat?**", async (route) => {
    if (status !== 200) return route.fulfill({ status, json: { error: "official_unavailable" } });
    const city = CITIES.find((c) => c.id === new URL(route.request().url()).searchParams.get("city"));
    if (!city) return route.fulfill({ status: 422, json: { error: "invalid" } });
    const days = city.official.provider === "vaktija.ba" ? izbihFor(new Date().getFullYear()) : diyanet;
    await route.fulfill({
      json: { cityId: city.id, provider: city.official.provider, locationId: city.official.id, fetchedAt: new Date().toISOString(), days },
    });
  });
}

export async function seed(page: Page, prefs: Partial<{ lang: "bs" | "tr"; cityId: string; name: string; theme: "light" | "dark" }> = {}) {
  await mockVakat(page);
  await page.addInitScript((p) => {
    if (!localStorage.getItem("seher.prefs.v1")) {
      localStorage.setItem("seher.prefs.v1", JSON.stringify({ lang: "bs", cityId: "sarajevo", name: "", theme: "light", onboarded: true, ...p }));
    }
  }, prefs);
}

export { izbih2026 };
