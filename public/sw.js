/* Academia service worker.
 * - Build assets (/_next/static) are immutable: cache-first.
 * - Page navigations: network-first; the last good copy of a page is served
 *   when offline, otherwise /offline.html.
 * - Never touches API routes, auth callbacks, public portfolio pages, RSC
 *   payloads or any other origin (Supabase, Anthropic). Pages hold no user
 *   data (it is fetched client-side), and the page cache is cleared on
 *   sign-out.
 */
const VERSION = "v1";
const STATIC_CACHE = `academia-static-${VERSION}`;
const PAGE_CACHE = `academia-pages-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icon.svg", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("academia-") && k !== STATIC_CACHE && k !== PAGE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "clear-pages") event.waitUntil(caches.delete(PAGE_CACHE));
});

const NEVER = [/^\/api\//, /^\/auth\//, /^\/p\//, /^\/local/, /^\/login/, /^\/signup/, /^\/reset-password/, /^\/verify-email/];

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (NEVER.some((r) => r.test(url.pathname))) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (req.mode === "navigate" && !req.headers.has("rsc")) {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok && res.type === "basic" && !res.redirected) {
            const cache = await caches.open(PAGE_CACHE);
            cache.put(url.pathname, res.clone());
          }
          return res;
        } catch {
          const cached = (await caches.match(url.pathname, { cacheName: PAGE_CACHE })) || (await caches.match(OFFLINE_URL));
          return cached || new Response("Offline", { status: 503, headers: { "content-type": "text/plain" } });
        }
      })(),
    );
  }
});
