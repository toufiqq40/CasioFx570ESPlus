/* Simple offline support: cache the app shell on install, then answer from the cache.
   Bump CACHE_VERSION whenever any file below changes so users receive the update. */
const CACHE_VERSION = "fx570es-v2";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
];

// Last-resort page when the network is down and nothing has been cached yet
const OFFLINE_PAGE = "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"utf-8\" />" +
  "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />" +
  "<title>Offline</title></head><body style=\"font-family:system-ui,sans-serif;" +
  "background:#14161b;color:#e5e7eb;display:flex;align-items:center;" +
  "justify-content:center;height:100vh;margin:0;text-align:center\">" +
  "<p>The calculator is not cached yet.<br />Reconnect once to enable offline use.</p></body></html>";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function offlinePage() {
  return new Response(OFFLINE_PAGE, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;

  // Page loads: network first (so updates show up), fall back to the cached page when offline.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            // keep the worker alive until the copy is stored
            event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.put("./index.html", copy)).catch(() => {}));
          }
          return res;
        })
        .catch(() => caches.match("./index.html")
          .then((r) => r || caches.match("./"))
          .then((r) => r || offlinePage()))
    );
    return;
  }

  // Everything else: cache first, then network (and remember it).
  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.put(req, copy)).catch(() => {}));
      }
      return res;
    }))
  );
});
