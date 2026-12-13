/* Service worker: gör att sidan fungerar offline.
 * Strategi: visa sparad version direkt och hämta en ny i bakgrunden
 * (nästa gång sidan öppnas syns uppdateringen). Översättnings-API:et
 * (annan domän) hanteras inte här och kräver alltid internet. */
const CACHE = "thai-v3";
const ASSETS = ["./", "index.html", "theme-init.js", "app.js", "data.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  const network = fetch(req)
    .then(async (res) => {
      if (res.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(req, res.clone());
      }
      return res;
    })
    .catch(() => null);
  event.waitUntil(network);

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(async (cached) => {
      if (cached) return cached;
      const res = await network;
      if (res) return res;
      if (req.mode === "navigate") {
        const page = await caches.match("index.html");
        if (page) return page;
      }
      return Response.error();
    }),
  );
});
