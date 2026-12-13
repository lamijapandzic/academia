import type { Page } from "@playwright/test";

export async function seed(page: Page, prefs: Partial<{ lang: "bs" | "tr"; cityId: string; name: string; theme: "light" | "dark" }> = {}) {
  await page.addInitScript((p) => {
    if (!localStorage.getItem("seher.prefs.v1")) {
      localStorage.setItem("seher.prefs.v1", JSON.stringify({ lang: "bs", cityId: "sarajevo", name: "", theme: "light", onboarded: true, ...p }));
    }
  }, prefs);
}
