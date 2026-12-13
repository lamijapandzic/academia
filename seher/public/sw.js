/* Seher service worker: offline shell + Web Push display.
 * Scheduling is done on the server; this worker only shows what it receives. */
// Cache names: "seher-<build>" for the precache of one deployment.
const PREFIX = "seher-";

/** Precache every page of the current build and the static files they reference. */
async function precache() {
  const res = await fetch("/offline.json", { cache: "no-store" });
  if (!res.ok) return;
  const { version, pages, assets } = await res.json();
  const name = PREFIX + version;
  if (await caches.has(name)) return;
  const cache = await caches.open(name);
  const statics = new Set(assets);
  for (const page of pages) {
    const r = await fetch(page, { cache: "no-store" });
    if (!r.ok) continue;
    const html = await r.clone().text();
    await cache.put(page, r);
    for (const m of html.matchAll(/\/_next\/static\/[^"'\s)\\]+/g)) statics.add(m[0]);
  }
  await Promise.all([...statics].map((u) => cache.add(u).catch(() => undefined)));
  // Only now drop older builds, so a failed precache never leaves us with nothing.
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== name).map((k) => caches.delete(k)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().catch(() => undefined).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(PREFIX) && k !== "runtime-v1").map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The app asks for a refresh on each start; a new deployment is then precached in the background.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "precache") event.waitUntil(precache().catch(() => undefined));
});

async function fromCache(req) {
  const keys = await caches.keys();
  for (const k of [...keys.filter((k) => k.startsWith(PREFIX)).reverse(), "runtime-v1"]) {
    const hit = await (await caches.open(k)).match(req, { ignoreSearch: req.mode === "navigate" });
    if (hit) return hit;
  }
  return undefined;
}

const RUNTIME = "runtime-v1";

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/admin")) return; // never cached

  // Immutable build assets and icons: cache first.
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      fromCache(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(RUNTIME).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Pages: network first (fresh content), fall back to the precached copy, then to home.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => (await fromCache(req)) || (await caches.match(req)) || (await fromCache(new Request("/"))) || Response.error()),
    );
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Seher", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      tag: data.tag,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
      for (const w of wins) if ("focus" in w) return w.navigate(url).then((c) => c && c.focus());
      return self.clients.openWindow(url);
    }),
  );
});
