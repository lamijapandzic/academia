import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import type { ApiDeps } from "./api";
import { clearOfficialMemory } from "./official-times";
import { vakat } from "./vakat-api";

const fixtures = path.join(import.meta.dirname, "../../test/fixtures");
const year2026 = readFileSync(path.join(fixtures, "vaktija-ba-77-2026.json"), "utf8");
const diyanet = readFileSync(path.join(fixtures, "diyanet-9541.html"), "utf8");

let up = true;
const calls: string[] = [];
const fetchStub = async (url: string) => {
  calls.push(url);
  if (!up) return new Response(null, { status: 503 });
  if (url === "https://api.vaktija.ba/vaktija/v1/77/2026") return new Response(year2026);
  if (url.startsWith("https://api.vaktija.ba/")) return new Response(null, { status: 404 });
  if (url === "https://namazvakitleri.diyanet.gov.tr/tr-TR/9541") return new Response(diyanet);
  return new Response(null, { status: 404 });
};

const deps = (now: string): ApiDeps & { fetch: typeof fetchStub } => ({
  pool: () => {
    throw new Error("no database in this test");
  },
  config: () => ({ databaseUrl: null, databaseCa: null, vapid: null, cronSecret: null }),
  sender: () => {
    throw new Error("unused");
  },
  now: () => new Date(now),
  fetch: fetchStub,
});

const get = (q: string, origin?: string) =>
  new Request(`http://app.test/api/vakat${q}`, { headers: { host: "app.test", ...(origin ? { origin } : {}) } });

beforeEach(() => {
  up = true;
  calls.length = 0;
  clearOfficialMemory();
});

describe("GET /api/vakat", () => {
  it("returns the official IZ BiH table for a Bosnian city, cacheable by the CDN", async () => {
    const res = await vakat(get("?city=sarajevo"), deps("2026-12-22T09:00:00Z"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("s-maxage");
    const body = await res.json();
    expect(body).toMatchObject({ cityId: "sarajevo", provider: "vaktija.ba", locationId: 77 });
    expect(body.days["2026-12-22"]).toEqual(["05:33", "07:12", "11:46", "13:55", "16:18", "17:45"]);
    expect(body.days["2026-12-14"]).toBeUndefined(); // older than a week: not sent
  });

  it("returns Diyanet's table for a Turkish city", async () => {
    const res = await vakat(get("?city=istanbul"), deps("2026-12-22T09:00:00Z"));
    const body = await res.json();
    expect(body.provider).toBe("diyanet");
    expect(body.days["2026-12-22"][2]).toBe("13:07");
  });

  it("asks the source once, then serves from memory", async () => {
    await vakat(get("?city=sarajevo"), deps("2026-12-22T09:00:00Z"));
    const n = calls.length;
    await vakat(get("?city=sarajevo"), deps("2026-12-22T10:00:00Z"));
    expect(calls.length).toBe(n);
  });

  it("keeps serving the last table while the source is down", async () => {
    await vakat(get("?city=sarajevo"), deps("2026-12-22T09:00:00Z"));
    up = false;
    const res = await vakat(get("?city=sarajevo"), deps("2026-12-22T19:00:00Z"));
    expect(res.status).toBe(200);
  });

  it("says so when the source has never been reachable", async () => {
    up = false;
    const res = await vakat(get("?city=sarajevo"), deps("2026-12-22T09:00:00Z"));
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("rejects unknown cities and cross-origin requests", async () => {
    expect((await vakat(get("?city=atlantis"), deps("2026-12-22T09:00:00Z"))).status).toBe(422);
    expect((await vakat(get("?city=sarajevo", "https://evil.test"), deps("2026-12-22T09:00:00Z"))).status).toBe(403);
  });
});
