import { EVENTS } from "@/lib/domain/events";

// Built once per deployment: the service worker precaches these pages (and the
// scripts they reference) so the whole app works offline after the first visit.
export const dynamic = "force-static";

const BUILT_AT = new Date().toISOString();

const PAGES = [
  "/",
  "/prayer",
  "/calendar",
  "/ramadan",
  "/duas",
  "/hadith",
  "/tasbih",
  "/tasbih/zikr",
  "/tracker",
  "/settings",
  "/settings/notifications",
  ...EVENTS.map((e) => `/calendar/${e.id}`),
];

export function GET() {
  return Response.json({ version: BUILT_AT, pages: PAGES, assets: ["/manifest.webmanifest", "/icons/icon-192.png", "/icons/badge-96.png"] });
}
