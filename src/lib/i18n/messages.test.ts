import { describe, expect, it } from "vitest";
import { ALL_NAV_ITEMS, NAV_SECTIONS } from "@/lib/navigation";
import { LOCALES, MESSAGES, translate, type MessageKey } from "./messages";

const keys = Object.keys(MESSAGES.en) as MessageKey[];

describe("messages", () => {
  it.each(LOCALES.filter((l) => l !== "en"))("%s translates every key", (locale) => {
    const missing = keys.filter((k) => !MESSAGES[locale][k]);
    expect(missing).toEqual([]);
  });
  it.each(LOCALES)("%s keeps the same placeholders", (locale) => {
    for (const k of keys) {
      const ph = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(ph(MESSAGES[locale][k] ?? ""), `${locale} ${k}`).toEqual(ph(MESSAGES.en[k]!));
    }
  });
  it("has a label for every navigation item and section, matching the English source", () => {
    for (const item of ALL_NAV_ITEMS) expect(MESSAGES.en[`nav.${item.id}` as MessageKey], item.id).toBe(item.label);
    for (const s of NAV_SECTIONS) expect(MESSAGES.en[`section.${s.id}` as MessageKey], s.id).toBe(s.label);
  });
  it("fills placeholders and falls back to English", () => {
    expect(translate("bs", "shell.weekOf", { week: 3, total: 15 })).toBe("Sedmica 3 od 15");
    expect(translate("tr", "shell.weekOf", { week: 3, total: 15 })).toBe("15 haftanın 3. haftası");
    expect(translate("en", "nav.tasks")).toBe("Tasks");
  });
});
