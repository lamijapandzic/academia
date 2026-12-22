import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fold } from "@/lib/text";
import { CITIES, cityById, nearestCity } from "./cities";

const migrations = path.join(import.meta.dirname, "../../../supabase/migrations");
const sql = readdirSync(migrations)
  .sort()
  .map((f) => readFileSync(path.join(migrations, f), "utf8"))
  .join("\n");

describe("city list", () => {
  it("matches the locations inserted by the migrations (devices reference them)", () => {
    const inserted = [...sql.matchAll(/^\s+\('([a-z-]+)', '(BA|TR)', '[^']+', -?[\d.]+, -?[\d.]+, '[^']+'\)/gm)].map((m) => m[1]);
    expect(new Set(inserted)).toEqual(new Set(CITIES.map((c) => c.id)));
    expect(inserted).toHaveLength(CITIES.length);
  });

  it("stores the same official source ids in the database", () => {
    const ids = new Map([...sql.matchAll(/\('([a-z-]+)', (\d+|null)::integer, (\d+|null)::integer\)/g)].map((m) => [m[1], [m[2], m[3]]]));
    for (const c of CITIES) {
      const [izbih, diyanet] = ids.get(c.id) ?? [];
      expect(c.official.provider === "vaktija.ba" ? izbih : diyanet, c.id).toBe(String(c.official.id));
    }
  });

  it("has all 81 Turkish provinces, each with its own Diyanet location", () => {
    const tr = CITIES.filter((c) => c.country === "TR");
    expect(tr).toHaveLength(81);
    expect(new Set(tr.map((c) => c.official.id)).size).toBe(81);
    for (const c of tr) {
      expect(c.lat).toBeGreaterThan(35.8);
      expect(c.lat).toBeLessThan(42.2);
      expect(c.lon).toBeGreaterThan(25.6);
      expect(c.lon).toBeLessThan(44.9);
    }
  });

  it("finds the nearest city for a location and by search without diacritics", () => {
    expect(nearestCity(36.2, 36.16)?.id).toBe("hatay"); // Antakya
    expect(nearestCity(41.68, 26.56)?.id).toBe("edirne");
    expect(CITIES.filter((c) => fold(c.name).includes("agri")).map((c) => c.id)).toContain("agri");
    expect(cityById("sanliurfa")?.name).toBe("Şanlıurfa");
  });
});
