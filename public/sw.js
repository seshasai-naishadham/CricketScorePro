const CACHE = "cricketscore-v5";
const SHELL = [
  "/",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/ground.jpg",
  "/fonts/dm-sans.ttf",
  "/fonts/libre-baskerville.ttf",
  "/fonts/patrick-hand-sc.ttf",
];
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("cricketscore-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith("/api/") ||
    url.pathname.includes("webpack-hmr") ||
    url.pathname.includes("__next")
  )
    return;
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cached = await caches.match("/");
        if (!self.navigator.onLine && cached) return cached;
        try {
          const response = await fetch(request, {
            signal: AbortSignal.timeout(3000),
          });
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(
              caches.open(CACHE).then((cache) => cache.put("/", copy)),
            );
          }
          return response;
        } catch {
          return cached || Response.error();
        }
      })(),
    );
  } else {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              event.waitUntil(
                caches.open(CACHE).then((cache) => cache.put(request, copy)),
              );
            }
            return response;
          }),
      ),
    );
  }
});
self.addEventListener("message", (event) => {
  if (event.data?.type !== "CACHE_ASSETS" || !Array.isArray(event.data.urls))
    return;
  const urls = event.data.urls.filter((value) => {
    try {
      const url = new URL(value);
      return (
        url.origin === self.location.origin &&
        url.pathname.startsWith("/_next/static/")
      );
    } catch {
      return false;
    }
  });
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        Promise.all(urls.map((url) => cache.add(url).catch(() => undefined))),
      ),
  );
});
