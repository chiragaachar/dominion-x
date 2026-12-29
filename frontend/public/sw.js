const cache = "dx-shell-4.2.0";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) =>
        c.addAll([
          "/offline.html",
          "/mark.svg",
          "/icon-192.png",
          "/icon-512.png",
          "/manifest.webmanifest",
        ]),
      )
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

// Wake the service worker on server push, even without a page or tab.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data?.json() || {};
  } catch {}
  const body =
    typeof data.body === "string"
      ? data.body.slice(0, 180)
      : "A Dominion X alert has triggered.";
  const tag =
    typeof data.tag === "string" && /^dx-(?:test-)?\d+$/.test(data.tag)
      ? data.tag
      : "dx-alert";
  event.waitUntil(
    self.registration.showNotification("Dominion X", {
      body,
      tag,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: "/" },
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const existing = clients.find(
        (client) => new URL(client.url).origin === self.location.origin,
      );
      if (existing) return existing.focus();
      return self.clients.openWindow("/");
    })(),
  );
});
