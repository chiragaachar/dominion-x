const cache = "dx-shell-4.1.0";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) => c.addAll(["/offline.html", "/mark.svg", "/icon-192.png", "/icon-512.png", "/manifest.webmanifest"]))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("dx-") && k !== cache)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  if (
    e.request.mode === "navigate" &&
    new URL(e.request.url).origin === self.location.origin
  )
    e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
  if (
    new URL(e.request.url).pathname === "/mark.svg" &&
    new URL(e.request.url).origin === self.location.origin
  )
    e.respondWith(caches.match("/mark.svg").then((r) => r || fetch(e.request)));
});
