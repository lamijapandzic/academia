import { describe, expect, it } from "vitest";
import { DUAS } from "@/content/duas-all";
import { fold } from "./text";

describe("fold", () => {
  it("ignores Bosnian and Turkish diacritics and case", () => {
    expect(fold("Džennet")).toBe("dzennet");
    expect(fold("ŞÜKÜR")).toBe("sukur");
    expect(fold("Istigfar")).toBe(fold("İstiğfar"));
    expect(fold("Đenaza")).toBe("djenaza");
    expect(fold("Mes‘ud")).toBe("mesud");
  });

  it("finds duas by transliteration typed without diacritics", () => {
    const hit = DUAS.filter((d) => fold(d.transliteration.bs).includes(fold("rabbena atina")));
    expect(hit.map((d) => d.id)).toContain("rabbana-atina");
  });
});
